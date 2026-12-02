import { DEMO, DEMO_ENABLED } from "./demo";

/** Local trial values. Shown only in test mode (never in production unless NEXT_PUBLIC_DEMO_MODE=on). */
export const isDevTrial = DEMO_ENABLED;
export const TEST_PHONE = DEMO.phone;
export const TEST_OTP = DEMO.code;
