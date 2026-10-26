"use client";
import Link from "next/link";
import { useState } from "react";
import Shell from "./Shell";
import { DEMO } from "@/lib/demo";

const FLOW = [
  { title: "Welcome", path: "/", doIt: "Open the home page on a phone and on a laptop.", expect: "Photo, blue tint and card. Sign up and Log in work. Google and Email link are greyed out." },
  { title: "Mobile number", path: "/signup?demo=1", doIt: `Enter ${DEMO.phone}, press Send code.`, expect: "Moves to the code step. A bad number such as 12345 shows an error." },
  { title: "Verify the code", doIt: `Enter ${DEMO.code}.`, expect: "Moves on. A wrong code shows an error. Resend stays locked for 60 seconds." },
  { title: "CNIC", doIt: `Enter ${DEMO.cnic}.`, expect: "The button stays off until 13 digits are typed. The CNIC is never shown again in full." },
  { title: "Full name", doIt: `Enter ${DEMO.name}.`, expect: "Needs at least 2 characters." },
  { title: "Privacy promise", doIt: "Tick the box, press Create my ID.", expect: "The button stays off until the box is ticked." },
  { title: "Success screen", path: "/signup?preview=done", doIt: "Finish the flow, or open the preview to skip ahead.", expect: "An ID like IK-XXXX-XXXX and a masked CNIC (*****-*******-1)." },
  { title: "Duplicate check", doIt: "Sign up again with the same phone or CNIC.", expect: "A generic \"could not complete sign-up\" message that never says which detail already exists." },
  { title: "Log in", path: "/login", doIt: `Enter ${DEMO.phone} and ${DEMO.code}.`, expect: "Shows the \"sessions arrive in the next update\" message (story S1-5)." },
  { title: "Urdu and right-to-left", doIt: "Press the اردو button on any screen.", expect: "Urdu text, right-to-left layout, card moves to the left on desktop." },
];

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {} };
  return (
    <div className="demo-row">
      <span>{label}</span><code>{value}</code>
      <button type="button" className="link" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
    </div>
  );
}

export default function DemoGuide() {
  const [done, setDone] = useState<Record<number, boolean>>({});
  const count = Object.values(done).filter(Boolean).length;
  return (
    <Shell wide>
      <h1 className="card-title">Demo and test guide</h1>
      <p className="hint">Walk through every screen in order. This page exists only in test mode and is hidden in production.</p>

      <h2>Test data (fake)</h2>
      <CopyRow label="Phone" value={DEMO.phone} />
      <CopyRow label="Code" value={DEMO.code} />
      <CopyRow label="CNIC" value={DEMO.cnic} />
      <CopyRow label="Name" value={DEMO.name} />
      <p className="fine">Each phone and CNIC works once per server run. To test again, change the last digits or restart the server.</p>

      <div className="row"><Link href="/signup?demo=1" className="btn">Start signup with test data filled in</Link></div>

      <h2>The full sequence ({count} of {FLOW.length} checked)</h2>
      <ol className="flow">
        {FLOW.map((s, i) => (
          <li key={s.title}>
            <label className="check">
              <input type="checkbox" checked={!!done[i]} onChange={(e) => setDone({ ...done, [i]: e.target.checked })} />
              <span><strong>{s.title}.</strong> {s.doIt}<br /><span className="hint">Expect: {s.expect}</span>
                {s.path && <> <Link href={s.path} className="link">Open</Link></>}</span>
            </label>
          </li>
        ))}
      </ol>
    </Shell>
  );
}
