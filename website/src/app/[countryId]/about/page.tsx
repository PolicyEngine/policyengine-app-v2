import type { Metadata } from "next";
import type { ReactNode } from "react";
import { softwarePaper, ukCharity, usSponsor } from "@/data/organization";
import { getSupportersWithTotals } from "@/data/supporters";
import { getMainAppHref } from "@/lib/toolsMenu";

type Params = Promise<{ countryId: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { countryId } = await params;
  return {
    title: "About",
    description:
      "PolicyEngine is a nonprofit that builds free, open-source software for calculating taxes and benefits. Who we are, who funds us and how to cite us.",
    alternates: {
      canonical: `https://www.policyengine.org/${countryId === "uk" ? "uk" : "us"}/about`,
    },
  };
}

const linkClassName =
  "tw:text-text-link tw:underline tw:underline-offset-2 tw:hover:text-text-link-hover";

function A({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className={linkClassName}>
      {children}
    </a>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="tw:mt-12 tw:md:mt-14">
      <h2 className="tw:text-2xl tw:font-semibold tw:tracking-tight tw:text-primary-900">
        {title}
      </h2>
      <div className="tw:mt-3 tw:space-y-4 tw:text-base tw:leading-relaxed tw:text-gray-700">
        {children}
      </div>
    </section>
  );
}

export default async function AboutPage({ params }: { params: Params }) {
  const { countryId } = await params;
  const uk = countryId === "uk";
  const model = `/${uk ? "uk" : "us"}/model`;
  const [first, second, third] = getSupportersWithTotals().map(
    ({ supporter: { name } }) =>
      name.endsWith("Foundation") ? `the ${name}` : name,
  );

  const unitedStates = (
    <p key="us">
      <strong>United States.</strong> The {usSponsor.name}, a {usSponsor.status}{" "}
      (EIN {usSponsor.ein}), fiscally sponsors PolicyEngine and receives
      donations on our behalf.
    </p>
  );
  const unitedKingdom = (
    <p key="uk">
      <strong>United Kingdom.</strong> PolicyEngine is a charity registered in
      England and Wales, <A href={ukCharity.url}>number {ukCharity.number}</A>.
    </p>
  );

  return (
    <article className="tw:mx-auto tw:max-w-[720px] tw:px-6 tw:py-12 tw:md:py-20 tw:font-sans">
      <h1 className="tw:text-3xl tw:md:text-4xl tw:font-bold tw:tracking-tight tw:text-primary-900">
        About PolicyEngine
      </h1>
      <p className="tw:mt-5 tw:text-xl tw:leading-relaxed tw:text-gray-700">
        PolicyEngine is a nonprofit. We build free, open-source software that
        calculates the taxes people owe and the benefits they can get, and
        estimates what happens when a government changes the rules.
      </p>

      <Section title="What you can do with it">
        <ul className="tw:list-disc tw:space-y-2 tw:pl-6">
          <li>
            Work out one household’s taxes and benefits, or design a reform and
            see its cost and who gains and loses, in{" "}
            <A href={getMainAppHref(uk ? "uk" : "us")}>our app</A>.
          </li>
          <li>
            Read <A href={`/${countryId}/research`}>our research</A> on
            {uk ? " UK" : " US"} policy.
          </li>
          <li>
            Run the same models yourself with{" "}
            <A href={`/${uk ? "uk" : "us"}/python`}>our Python package</A>, or
            add them to your product with{" "}
            <A href={`/${uk ? "uk" : "us"}/api`}>our household API</A>.
          </li>
        </ul>
      </Section>

      <Section title="How our estimates work">
        <p>
          We write tax and benefit law as code, then run that code on data that
          represents {uk ? "the UK’s" : "the country’s"} households. These pages
          explain <A href={model}>how it works</A>,{" "}
          <A href={`${model}/rules/coverage`}>what we cover</A>,{" "}
          <A href={`${model}/data/pipeline`}>the data</A>,{" "}
          <A href={`${model}/behavioral`}>our assumptions</A>, and{" "}
          <A href={`${model}/data/validation`}>our checks and limits</A>.
        </p>
      </Section>

      <Section title="Who we are">
        <p>
          We launched PolicyEngine in the UK in October 2021. Max Ghenis, a
          co-founder, leads it as CEO.{" "}
          <A href={`/${countryId}/team`}>Meet the team</A>.
        </p>
        {uk ? [unitedKingdom, unitedStates] : [unitedStates, unitedKingdom]}
      </Section>

      <Section title="Who funds us">
        <p>
          Grants, contracts and donations pay for our work.{" "}
          <A href={`/${countryId}/supporters`}>Our supporters page</A> lists
          funders, amounts and dates. The largest totals there come from {first}
          , {second} and {third}. You can{" "}
          <A href={`/${countryId}/donate`}>donate</A> too.
        </p>
      </Section>

      <Section title="Who uses it">
        <p>
          Governments, researchers and benefit services.{" "}
          <A href={`/${countryId}/users`}>See who has used PolicyEngine</A> and
          how, with sources.
        </p>
      </Section>

      <Section title="Reuse our code">
        <p>
          We publish our{" "}
          <A href="https://github.com/PolicyEngine">code on GitHub</A>. Our US
          and UK tax and benefit models use the{" "}
          <A href="https://www.gnu.org/licenses/agpl-3.0.en.html">
            AGPL-3.0 {uk ? "licence" : "license"}
          </A>
          . You can use, change and share them. If you share a copy, or let
          people use your changed version over a network, you must give them its
          source code under the same {uk ? "licence" : "license"}.
        </p>
      </Section>

      <Section title="Cite us">
        <p>To cite the software, use our peer-reviewed paper:</p>
        <p className="tw:border-l-2 tw:border-primary-500 tw:pl-4">
          {softwarePaper.citation}{" "}
          <A href={softwarePaper.url}>{softwarePaper.url}</A>
        </p>
        <p>
          To cite an estimate, link to the page or report you took it from, and
          give its date and the model version it names. The paper’s reviewers
          assessed the software, and they didn’t check individual estimates.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Write to{" "}
          <A href="mailto:hello@policyengine.org">hello@policyengine.org</A>. To
          report an error in a tax or benefit rule,{" "}
          <A
            href={`https://github.com/PolicyEngine/policyengine-${uk ? "uk" : "us"}/issues`}
          >
            open an issue on GitHub
          </A>
          .
        </p>
      </Section>
    </article>
  );
}
