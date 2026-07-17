import { CreatePactForm } from "@/components/create-pact-form";

export default function CreatePage() {
  return (
    <main className="shell page-shell create-page">
      <section className="create-hero">
        <div className="eyebrow">
          <span>NEW</span> Start a Vouch
        </div>
        <div className="page-intro">
          <h1>Make the plan real.</h1>
          <p>Pick the plan, set the deposit, and send the link to your friends.</p>
        </div>
        <div className="create-roadmap" aria-label="Three parts of a Vouch">
          <div><span>01</span><strong>The plan</strong></div>
          <div><span>02</span><strong>The timing</strong></div>
          <div><span>03</span><strong>The deposit</strong></div>
        </div>
      </section>
      <CreatePactForm />
    </main>
  );
}
