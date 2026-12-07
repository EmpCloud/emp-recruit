import { test, expect, type Page } from "@playwright/test";

const interview = { id: "interview-1", title: "Engineering interview", application_id: "app-1", type: "video", round: 1, scheduled_at: "2099-05-05T10:00:00Z", duration_minutes: 60, status: "scheduled", candidate_name: "Morgan Smith", job_title: "Engineer", panelist_count: 0, panelists: [], feedback: [], application: null, notes: "" };
const job = { id: "job-1", title: "Engineer", status: "draft", employment_type: "full_time", department: "Engineering", location: "Remote", created_at: "2026-01-01" };
const candidate = { id: "candidate-1", first_name: "Morgan", last_name: "Smith", email: "morgan@example.test", source: "direct", created_at: "2026-01-01" };
const application = { id: "app-1", candidate_id: candidate.id, candidate_first_name: "Morgan", candidate_last_name: "Smith", job_title: "Engineer", stage: "applied", source: "direct", applied_at: "2026-01-01" };
const offer = { id: "offer-1", application_id: "app-1", candidate_name: "Morgan Smith", candidate_first_name: "Morgan", candidate_last_name: "Smith", job_title: "Engineer", status: "draft", salary_amount: 500000, salary_currency: "INR", created_at: "2026-01-01" };
const referral = { id: "referral-1", candidate_name: "Morgan Smith", job_title: "Engineer", status: "submitted", created_at: "2026-01-01" };
const checklist = { id: "checklist-1", status: "not_started", candidate_name: "Morgan Smith", job_title: "Engineer", progress: { total: 1, completed: 0, percentage: 0 }, joining_date: "2099-01-01" };
const template = { id: "template-1", name: "Engineering onboarding", description: "New hires", task_count: 0 };

async function session(page: Page, role = "org_admin") {
  await page.addInitScript((role) => {
    localStorage.setItem("i18nextLng", "en");
    localStorage.setItem("user", JSON.stringify({ id: 1, empcloudUserId: 1, empcloudOrgId: 1, orgId: 1, role, firstName: "Local", lastName: "Reviewer" }));
  }, role);
}

const cases = [
  { page: "/jobs", endpoint: "/jobs", record: job, action: "Delete Engineer", name: "Engineer" },
  { page: "/candidates", endpoint: "/candidates", record: candidate, action: "Archive Morgan Smith", name: "Morgan Smith", method: "POST" },
  { page: "/applications", endpoint: "/applications", record: application, action: "Delete Morgan Smith", name: "Morgan Smith" },
  { page: "/interviews", endpoint: "/interviews", record: interview, action: "Delete Engineering interview", name: "Morgan Smith" },
  { page: "/offers", endpoint: "/offers", record: offer, action: "Delete Engineer", name: "Morgan Smith" },
  { page: "/referrals", endpoint: "/referrals", record: referral, action: "Delete Morgan Smith", name: "Morgan Smith" },
  { page: "/onboarding", endpoint: "/onboarding/checklists", record: checklist, action: "Delete Morgan Smith", name: "Morgan Smith" },
  { page: "/onboarding/templates", endpoint: "/onboarding/templates", record: template, action: "Delete Engineering onboarding", name: "Engineering onboarding", array: true },
];

for (const item of cases) {
  test(`${item.page}: remove updates the table without reloading`, async ({ page }) => {
    await session(page);
    let deleted = false;
    let listReads = 0;
    await page.route("**/api/v1/**", (route) => {
      const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
      if (path.startsWith(`${item.endpoint}/${item.record.id}`) && route.request().method() === (item.method || "DELETE")) {
        deleted = true;
        return route.fulfill({ json: { success: true, data: { deleted: true } } });
      }
      if (path === item.endpoint) {
        listReads++;
        const rows = deleted ? [] : [item.record];
        return route.fulfill({ json: { success: true, data: item.array ? rows : { data: rows, total: rows.length, page: 1, perPage: 10, totalPages: 1 } } });
      }
      return route.fulfill({ json: { success: true, data: [] } });
    });
    await page.goto(item.page);
    await expect(page.getByRole("button", { name: item.action, exact: true }).first()).toBeVisible();
    await page.getByRole("button", { name: item.action, exact: true }).first().click();
    const confirm = page.getByRole("dialog");
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: item.method ? "Archive" : "Delete", exact: true }).click();
    await expect(confirm).toBeHidden();
    await expect(page.getByRole("button", { name: item.action, exact: true })).toHaveCount(0);
    expect(deleted).toBe(true);
    expect(listReads).toBeGreaterThan(1);
  });
}

test("failed deletion retains the row and displays the server reason", async ({ page }) => {
  await session(page);
  await page.route("**/api/v1/**", (route) => {
    if (route.request().method() === "DELETE") return route.fulfill({ status: 403, json: { success: false, error: { message: "You do not have permission to remove this job." } } });
    return route.fulfill({ json: { success: true, data: { data: [job], total: 1 } } });
  });
  await page.goto("/jobs");
  await page.getByRole("button", { name: "Delete Engineer", exact: true }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("You do not have permission to remove this job.", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Engineer", exact: true }).first()).toBeVisible();
});

test("deleting the last row on page 2 returns to page 1", async ({ page }) => {
  await session(page);
  let deleted = false;
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === "DELETE") { deleted = true; return route.fulfill({ json: { success: true, data: { deleted: true } } }); }
    const current = Number(url.searchParams.get("page") || 1);
    return route.fulfill({ json: { success: true, data: { data: current === 2 && deleted ? [] : [job], total: deleted ? 10 : 11, perPage: 10, page: current } } });
  });
  await page.goto("/jobs?page=2");
  await page.getByRole("button", { name: "Delete Engineer", exact: true }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL(/page=1/);
  await expect(page.getByRole("link", { name: "Engineer", exact: true }).first()).toBeVisible();
});

test("edit an interview and see updated data on returning to its table", async ({ page }) => {
  await session(page);
  let row = { ...interview };
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    if (path === "/interviews/interview-1" && route.request().method() === "PUT") {
      row = { ...row, ...route.request().postDataJSON() };
      return route.fulfill({ json: { success: true, data: row } });
    }
    if (path === "/interviews/interview-1") return route.fulfill({ json: { success: true, data: row } });
    if (path === "/interviews") return route.fulfill({ json: { success: true, data: { data: [row], total: 1 } } });
    return route.fulfill({ json: { success: true, data: [] } });
  });
  await page.goto("/interviews");
  await page.getByRole("link", { name: "Edit Engineering interview", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Updated engineering interview");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Updated engineering interview" })).toBeVisible();
  await page.getByRole("button", { name: /Back to Interviews/i }).click();
  await expect(page.getByText("Updated engineering interview", { exact: true })).toBeVisible();
});

test("employee panelists do not see staff edit/delete actions", async ({ page }) => {
  await session(page, "employee");
  await page.route("**/api/v1/**", (route) => route.fulfill({ json: { success: true, data: { data: [interview], total: 1 } } }));
  await page.goto("/interviews");
  await expect(page.getByText("Engineering interview", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Delete Engineering/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Edit Engineering/ })).toHaveCount(0);
});


test("add an application and update the table without a reload", async ({ page }) => {
  await session(page);
  let created = false;
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    if (path === "/applications" && route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toEqual({ candidate_id: candidate.id, job_id: job.id, source: "direct" });
      created = true;
      return route.fulfill({ json: { success: true, data: application } });
    }
    const rows = path === "/candidates" ? [candidate] : path === "/jobs" ? [job] : path === "/applications" && created ? [application] : [];
    return route.fulfill({ json: { success: true, data: { data: rows, total: rows.length } } });
  });
  await page.goto("/applications");
  await page.getByRole("button", { name: "Add application", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Candidate", exact: true }).selectOption(candidate.id);
  await dialog.getByRole("combobox", { name: "Job", exact: true }).selectOption(job.id);
  await dialog.getByRole("button", { name: "Add", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Morgan Smith", { exact: true })).toBeVisible();
});

test("confirmation keeps keyboard focus inside and cancellation keeps the row", async ({ page }) => {
  await session(page);
  let writes = 0;
  await page.route("**/api/v1/**", (route) => {
    if (route.request().method() !== "GET") writes++;
    return route.fulfill({ json: { success: true, data: { data: [job], total: 1 } } });
  });
  await page.goto("/jobs");
  const remove = page.getByRole("button", { name: "Delete Engineer", exact: true }).first();
  await remove.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("button", { name: "Delete", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(remove).toBeFocused();
  expect(writes).toBe(0);
});
