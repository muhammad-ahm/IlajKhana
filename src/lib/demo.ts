// Test mode: on in development, off in production unless NEXT_PUBLIC_DEMO_MODE=on.
export const DEMO_ENABLED = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_DEMO_MODE === "on";

// Fake data only. Never use a real phone number or CNIC for testing.
export const DEMO = {
  phone: "0300 1234567",
  code: "123456",
  cnic: "42101-1234567-1",
  name: "Test Patient",
  sampleId: "IK-7K4Q-XP97",
  sampleMask: "*****-*******-1",
};
