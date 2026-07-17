import Link from "next/link";
import { ArrowRight, Check, KeyRound, ShieldCheck, Users } from "lucide-react";
import { brand } from "@/lib/brand";

export default function Home() {
  return (
    <main>
      <section className="hero shell">
        <div className="hero-copy">
          <div className="eyebrow"><span>01</span> Refundable attendance deposits</div>
          <h1>
            Your friends can cancel.
            <em>Their deposit can’t.</em>
          </h1>
          <p className="hero-lede">
            Everyone puts down the same amount. Show up and get it back. If someone flakes, the
            people who came split their deposit.
          </p>
          <div className="hero-actions">
            <Link className="button button-primary" href="/create">
              Start a Vouch <ArrowRight size={18} />
            </Link>
            <a className="text-link" href="#how-it-works">See how it works</a>
          </div>
          <p className="testnet-note"><ShieldCheck size={16} /> Testnet MON only. No real money.</p>
        </div>

        <div className="ticket-wrap" aria-label={`Example ${brand.name}`}>
          <div className="ticket-stub">
            <span>{brand.mark}</span>
            <span>001</span>
          </div>
          <article className="ticket">
            <div className="ticket-topline">
              <span>LOCKED PLAN</span>
              <span className="status-dot">OPEN</span>
            </div>
            <h2>Friday dinner</h2>
            <p>21:00 · Athens</p>
            <div className="ticket-rule" />
            <div className="ticket-grid">
              <div><small>DEPOSIT</small><strong>1 MON</strong></div>
              <div><small>FRIENDS IN</small><strong>4 / 6</strong></div>
            </div>
            <div className="ticket-promise"><Check size={18} /> Returned when you show up</div>
          </article>
        </div>
      </section>

      <section className="marquee" aria-label={`${brand.name} value proposition`}>
        <div className="marquee-track">
          {Array.from({ length: 4 }, (_, index) => (
            <span className="marquee-copy" aria-hidden={index > 0} key={index}>
              MAKE THE PLAN <b>•</b> LOCK THE DEPOSIT <b>•</b> SHOW UP <b>•</b> GET IT BACK <b>•</b>
            </span>
          ))}
        </div>
      </section>

      <section className="vision shell" id="why-it-matters">
        <div className="vision-heading">
          <div className="eyebrow"><span>02</span> Why it matters</div>
          <h2>Great plans shouldn’t die in the <span>group chat.</span></h2>
        </div>

        <div className="vision-grid">
          <article className="vision-story">
            <p className="vision-lede">
              Everyone has a group chat full of plans that never happened.
            </p>
            <p>
              Movies. Karting. Airsoft. A dance class. Dinner. People were interested, but nobody
              picked a date, made the booking, or committed. And sometimes everyone said yes, then
              half the group never showed up.
            </p>
            <p>
              Vouch makes the yes mean something. One person starts it, everyone puts down the same
              deposit, and the plan is real.
            </p>
          </article>

          <aside className="vision-tech">
            <span className="card-kicker">What happens</span>
            <h3>Pick a deposit. Send the link.</h3>
            <p>
              Your friends join with their wallets. The amount and deadlines stay the same for
              everyone.
            </p>
            <div className="vision-mechanics">
              <div><span>01</span><p>Everyone puts the same amount of testnet MON into the smart contract.</p></div>
              <div><span>02</span><p>Each guest gets a private code tied to the wallet they joined with.</p></div>
              <div><span>03</span><p>People who show up get their deposit back and split what the no-shows left behind.</p></div>
            </div>
          </aside>
        </div>

        <p className="vision-statement">
          Vouch doesn’t turn friendship into a transaction. It makes “I’m in” mean something.
        </p>
      </section>

      <section className="steps shell" id="how-it-works">
        <div className="section-heading">
          <div className="eyebrow"><span>03</span> How it works</div>
          <h2>Three steps.<br />No awkward chasing.</h2>
        </div>
        <div className="step-grid">
          <article className="step-card">
            <div className="step-icon"><Users /></div>
            <span>01</span>
            <h3>Lock the plan</h3>
            <p>Set the time, number of people, and refundable deposit.</p>
          </article>
          <article className="step-card offset">
            <div className="step-icon"><KeyRound /></div>
            <span>02</span>
            <h3>Check in together</h3>
            <p>Friends show their private attendance code to the host during the event window.</p>
          </article>
          <article className="step-card">
            <div className="step-icon"><Check /></div>
            <span>03</span>
            <h3>Claim your share</h3>
            <p>After check-in closes, the people who came get their deposit back and split the no-show pool.</p>
          </article>
        </div>
      </section>

      <section className="closing-cta shell">
        <p>Stop sending “are you still coming?”</p>
        <h2>Put something behind the plan.</h2>
        <Link className="button button-primary" href="/create">
          Start your first Vouch <ArrowRight size={18} />
        </Link>
      </section>
    </main>
  );
}
