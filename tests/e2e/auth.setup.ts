import { expect, test as setup } from "@playwright/test";
import { ADMIN_EMAIL, ADMIN_STATE, loginViaUi } from "./helpers";

setup("admin masuk lewat UI dengan OTP", async ({ page }) => {
  await loginViaUi(page, ADMIN_EMAIL);
  await expect(page).toHaveURL("/beranda");
  await expect(page.getByTestId("greeting")).toHaveText("Admin");
  await expect(page.getByRole("link", { name: "Admin" })).toBeVisible();
  await page.context().storageState({ path: ADMIN_STATE });
});
