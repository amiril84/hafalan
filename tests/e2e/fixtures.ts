import { test as base } from "@playwright/test";

let counter = 0;
/**
 * IP klien unik per konteks browser (header CF-Connecting-IP). `wrangler dev` meneruskan header
 * ini apa adanya, sehingga batas OTP per IP tidak saling memengaruhi antar tes. Di produksi
 * header ini selalu ditimpa Cloudflare.
 */
export function nextIp(): string {
  counter++;
  const worker = Number(process.env.TEST_WORKER_INDEX ?? 0) % 250;
  return `10.${worker + 1}.${Math.floor(counter / 250) % 250}.${(counter % 250) + 1}`;
}

export const test = base.extend({
  extraHTTPHeaders: async ({}, use) => {
    await use({ "cf-connecting-ip": nextIp() });
  },
});

export { expect } from "@playwright/test";
