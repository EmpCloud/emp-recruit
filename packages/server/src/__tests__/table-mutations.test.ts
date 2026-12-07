import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ findOne: vi.fn(), findMany: vi.fn(), count: vi.fn(), deleteMany: vi.fn(), transaction: vi.fn(), updateMany: vi.fn(), raw: vi.fn() }));
vi.mock("../db/adapters", () => ({ getDB: () => db }));
vi.mock("../db/empcloud", () => ({ findUserById: vi.fn(), findOrgById: vi.fn(), getEmpCloudDB: vi.fn() }));
vi.mock("../utils/logger", () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock("../services/email/email.service", () => ({ sendEmail: vi.fn(), sendTemplatedEmail: vi.fn() }));
vi.mock("../services/recruitment-ops/recruitment-ops.service", () => ({ dispatchAutomationEvent: vi.fn() }));

vi.mock("../services/job-board/job-board.service", () => ({ publishJobToBoards: vi.fn() }));

import { deleteJob, listJobs, getJob, changeStatus } from "../services/job/job.service";
import { deleteInterview } from "../services/interview/interview.service";
import { deleteApplication } from "../services/application/application.service";
import { deleteReferral } from "../services/referral/referral.service";
import { deleteChecklist, deleteTemplate } from "../services/onboarding/onboarding.service";

beforeEach(() => {
  vi.resetAllMocks();
  db.transaction.mockImplementation(async (callback) => callback(db));
  db.count.mockResolvedValue(0);
  db.deleteMany.mockResolvedValue(1);
  db.raw.mockResolvedValue([[]]);
});

describe.each([
  { name: "interview", remove: deleteInterview, table: "interviews", record: { status: "scheduled" } },
  { name: "application", remove: deleteApplication, table: "applications", record: { stage: "applied" } },
  { name: "referral", remove: deleteReferral, table: "referrals", record: { status: "submitted" } },
  { name: "onboarding template", remove: deleteTemplate, table: "onboarding_templates", record: {} },
  { name: "onboarding checklist", remove: deleteChecklist, table: "onboarding_checklists", record: { status: "not_started", application_id: "app-1" } },
])("$name removal", ({ remove, table, record }) => {
  it("scopes lookup and deletion to the authenticated organization", async () => {
    db.findOne.mockResolvedValue({ id: "record-1", organization_id: 7, ...record });
    await remove(7, "record-1");
    expect(db.findOne).toHaveBeenCalledWith(table, { id: "record-1", organization_id: 7 });
    expect(db.deleteMany).toHaveBeenCalledTimes(1);
    expect(db.deleteMany).toHaveBeenCalledWith(table, { id: "record-1", organization_id: 7 });
    expect(db.transaction).toHaveBeenCalledOnce();
  });
  it("does not delete a missing record or another organization's record", async () => {
    db.findOne.mockResolvedValue(null);
    await expect(remove(7, "foreign-record")).rejects.toMatchObject({ statusCode: 404 });
    expect(db.deleteMany).not.toHaveBeenCalled();
  });
  it("does not claim success when the row was not removed", async () => {
    db.findOne.mockResolvedValue({ id: "record-1", ...record });
    db.deleteMany.mockResolvedValue(0);
    await expect(remove(7, "record-1")).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("hiring-history safeguards", () => {
  it.each(["completed", "in_progress"])("retains %s interviews", async (status) => {
    db.findOne.mockResolvedValue({ status });
    await expect(deleteInterview(7, "interview-1")).rejects.toMatchObject({ statusCode: 409 });
    expect(db.deleteMany).not.toHaveBeenCalled();
  });
  it.each(["interview_feedback", "interview_recordings"])("retains interviews with %s", async (table) => {
    db.findOne.mockResolvedValue({ status: "scheduled" });
    db.count.mockImplementation(async (name) => name === table ? 1 : 0);
    await expect(deleteInterview(7, "interview-1")).rejects.toMatchObject({ statusCode: 409 });
    expect(db.deleteMany).not.toHaveBeenCalled();
  });
  it.each(["interviews", "ai_interviews", "offers", "onboarding_checklists", "referrals"])("retains applications linked to %s", async (table) => {
    db.findOne.mockResolvedValue({ stage: "applied" });
    db.count.mockImplementation(async (name) => name === table ? 1 : 0);
    await expect(deleteApplication(7, "app-1")).rejects.toMatchObject({ statusCode: 409 });
    expect(db.deleteMany).not.toHaveBeenCalled();
  });
  it("retains hired applications", async () => {
    db.findOne.mockResolvedValue({ stage: "hired" });
    await expect(deleteApplication(7, "app-1")).rejects.toMatchObject({ statusCode: 409 });
    expect(db.deleteMany).not.toHaveBeenCalled();
  });
  it.each(["hired", "bonus_eligible", "bonus_paid"])("retains %s referrals", async (status) => {
    db.findOne.mockResolvedValue({ status });
    await expect(deleteReferral(7, "ref-1")).rejects.toMatchObject({ statusCode: 409 });
    expect(db.deleteMany).not.toHaveBeenCalled();
  });
  it("retains templates used by onboarding", async () => {
    db.findOne.mockResolvedValue({ id: "template-1" });
    db.count.mockResolvedValue(1);
    await expect(deleteTemplate(7, "template-1")).rejects.toMatchObject({ statusCode: 409 });
    expect(db.deleteMany).not.toHaveBeenCalled();
  });
  it("retains auto-generated checklists so they are not recreated after deletion", async () => {
    db.findOne.mockResolvedValue({ status: "not_started", application_id: "app-1" });
    db.count.mockImplementation(async (table) => table === "offers" ? 1 : 0);
    await expect(deleteChecklist(7, "check-1")).rejects.toMatchObject({ statusCode: 409 });
    expect(db.deleteMany).not.toHaveBeenCalled();
  });
  it.each(["in_progress", "completed"])("retains %s checklists", async (status) => {
    db.findOne.mockResolvedValue({ status, application_id: "app-1" });
    await expect(deleteChecklist(7, "check-1")).rejects.toMatchObject({ statusCode: 409 });
    expect(db.deleteMany).not.toHaveBeenCalled();
  });
});


describe("job archival", () => {
  it("atomically hides a job and closes it without deleting linked records", async () => {
    db.updateMany.mockResolvedValue(1);
    await expect(deleteJob(7, "job-1", 5)).resolves.toBe(true);
    expect(db.updateMany).toHaveBeenCalledWith("job_postings", { id: "job-1", organization_id: 7, archived_at: null }, expect.objectContaining({ archived_at: expect.any(Date), archived_by: 5, status: "closed" }));
    expect(db.deleteMany).not.toHaveBeenCalled();
  });
  it("does not claim to remove an already archived or foreign job", async () => {
    db.updateMany.mockResolvedValue(0);
    await expect(deleteJob(7, "job-1", 5)).rejects.toMatchObject({ statusCode: 404 });
  });
  it.each(["", "engineer"])("excludes archived jobs from list/count queries with search %s", async (search) => {
    if (search) {
      db.raw.mockResolvedValueOnce([[{ total: 0 }]]).mockResolvedValueOnce([[]]);
    } else {
      db.findMany.mockResolvedValue({ data: [], total: 0 });
    }
    await listJobs(7, { search });
    if (search) {
      expect(db.raw).toHaveBeenNthCalledWith(1, expect.stringContaining("archived_at IS NULL"), [7, "%engineer%", "%engineer%", "%engineer%"]);
      expect(db.raw).toHaveBeenNthCalledWith(2, expect.stringContaining("archived_at IS NULL"), [7, "%engineer%", "%engineer%", "%engineer%", 20, 0]);
    } else {
      expect(db.findMany).toHaveBeenCalledWith("job_postings", expect.objectContaining({ filters: { organization_id: 7, archived_at: null } }));
    }
  });
  it("does not open an archived posting from its old URL", async () => {
    db.findOne.mockResolvedValue(null);
    await expect(getJob(7, "job-1")).rejects.toMatchObject({ statusCode: 404 });
    expect(db.findOne).toHaveBeenCalledWith("job_postings", { id: "job-1", organization_id: 7, archived_at: null });
  });
  it("does not reopen an archived posting", async () => {
    db.findOne.mockResolvedValue(null);
    await expect(changeStatus(7, "job-1", "open" as any)).rejects.toMatchObject({ statusCode: 404 });
    expect(db.findOne).toHaveBeenCalledWith("job_postings", { id: "job-1", organization_id: 7, archived_at: null });
  });
});
