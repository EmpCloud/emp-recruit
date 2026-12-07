import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import jwt from "jsonwebtoken";
import type { Server } from "node:http";

const services = vi.hoisted(() => ({ job: vi.fn(), interview: vi.fn(), application: vi.fn(), referral: vi.fn(), template: vi.fn(), checklist: vi.fn(), update: vi.fn() }));
vi.mock("../config", () => ({ config: { jwt: { secret: "local-table-route-test-secret" } } }));
vi.mock("../db/empcloud", () => ({ API_KEY_PREFIX: "empc_", findValidApiKey: vi.fn(), findUserById: vi.fn(), findOrgById: vi.fn(), getUserPermissions: vi.fn() }));
vi.mock("../utils/logger", () => ({ logger: { error: vi.fn() } }));
vi.mock("../services/job/job.service", () => ({ deleteJob: services.job }));
vi.mock("../services/recruitment/recruitment.service", () => ({}));
vi.mock("../services/interview/interview.service", () => ({ deleteInterview: services.interview, updateInterview: services.update }));
vi.mock("../services/application/application.service", () => ({ deleteApplication: services.application }));
vi.mock("../services/referral/referral.service", () => ({ deleteReferral: services.referral }));
vi.mock("../services/onboarding/onboarding.service", () => ({ deleteTemplate: services.template, deleteChecklist: services.checklist }));
vi.mock("../services/interview/recording.service", () => ({}));
vi.mock("../services/ai/evaluation.service", () => ({}));
vi.mock("../services/screening/screening.service", () => ({}));
vi.mock("../api/middleware/upload.middleware", () => ({ recordingUpload: { single: () => (_req: unknown, _res: unknown, next: () => void) => next() } }));

import { jobRoutes } from "../api/routes/job.routes";
import { interviewRoutes } from "../api/routes/interview.routes";
import { applicationRoutes } from "../api/routes/application.routes";
import { referralRoutes } from "../api/routes/referral.routes";
import { onboardingRoutes } from "../api/routes/onboarding.routes";
import { errorHandler } from "../api/middleware/error.middleware";

let server: Server;
let base: string;
const id = "11111111-1111-4111-8111-111111111111";
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use("/jobs", jobRoutes);
  app.use("/interviews", interviewRoutes);
  app.use("/applications", applicationRoutes);
  app.use("/referrals", referralRoutes);
  app.use("/onboarding", onboardingRoutes);
  app.use(errorHandler);
  server = await new Promise<Server>((resolve) => { const instance = app.listen(0, "127.0.0.1", () => resolve(instance)); });
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(async () => { await new Promise<void>((resolve, reject) => server?.close((error) => error ? reject(error) : resolve())); });
beforeEach(() => { vi.clearAllMocks(); services.update.mockResolvedValue({ id, title: "Updated interview" }); });

function headers(role = "org_admin") {
  const token = jwt.sign({ empcloudUserId: 5, empcloudOrgId: 7, role, type: "access" }, "local-table-route-test-secret", { expiresIn: "1m" });
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

describe.each([
  { path: `/jobs/${id}`, service: services.job },
  { path: `/interviews/${id}`, service: services.interview },
  { path: `/applications/${id}`, service: services.application },
  { path: `/referrals/${id}`, service: services.referral },
  { path: `/onboarding/templates/${id}`, service: services.template },
  { path: `/onboarding/checklists/${id}`, service: services.checklist },
])("DELETE $path", ({ path, service }) => {
  it("requires authentication", async () => {
    expect((await fetch(base + path, { method: "DELETE" })).status).toBe(401);
    expect(service).not.toHaveBeenCalled();
  });
  it("rejects employee writes", async () => {
    expect((await fetch(base + path, { method: "DELETE", headers: headers("employee") })).status).toBe(403);
    expect(service).not.toHaveBeenCalled();
  });
  it("uses the authenticated tenant and returns the deletion result", async () => {
    const response = await fetch(base + path + "?organization_id=999", { method: "DELETE", headers: headers() });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, data: { deleted: true } });
    if (path.startsWith("/jobs/")) expect(service).toHaveBeenCalledWith(7, id, 5);
    else expect(service).toHaveBeenCalledWith(7, id);
  });
});

describe("interview editing validation", () => {
  it.each([
    { title: "   " }, { title: "x".repeat(201) }, { round: 0 }, { round: 1.5 }, { duration_minutes: 10 },
    { duration_minutes: 481 }, { scheduled_at: "invalid" }, { scheduled_at: "2020-01-01T00:00:00Z" },
    { meeting_link: "javascript:alert(1)" }, { type: "arbitrary" },
  ])("rejects invalid data %j", async (body) => {
    const response = await fetch(`${base}/interviews/${id}`, { method: "PUT", headers: headers(), body: JSON.stringify(body) });
    expect(response.status).toBe(400);
    expect(services.update).not.toHaveBeenCalled();
  });
  it("accepts a valid partial edit without forcing a new schedule time", async () => {
    const response = await fetch(`${base}/interviews/${id}`, { method: "PUT", headers: headers(), body: JSON.stringify({ title: " Updated interview ", notes: "Updated notes" }) });
    expect(response.status).toBe(200);
    expect(services.update).toHaveBeenCalledWith(7, id, expect.objectContaining({ title: "Updated interview", notes: "Updated notes" }));
  });
  it("rejects employee edits", async () => {
    const response = await fetch(`${base}/interviews/${id}`, { method: "PUT", headers: headers("employee"), body: JSON.stringify({ title: "Attempt" }) });
    expect(response.status).toBe(403);
    expect(services.update).not.toHaveBeenCalled();
  });
});
