import { loadFixtures } from './fixture-input.js';
import { createProvider, extractFields, explainReport } from '../../src/llm/index.js';

async function main(): Promise<void> {
  const providerName = (process.env.LLM_PROVIDER ?? 'jarvis').toLowerCase();
  const jarvisKey = process.env.JARVISLABS_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;

  if (providerName === 'gemini' && !geminiKey) {
    console.log(
      'llm:smoke skipped: GEMINI_API_KEY is not set. Set GEMINI_API_KEY to run live Gemini tests.',
    );
    return;
  }

  if (providerName === 'jarvis' && !jarvisKey) {
    console.log(
      'llm:smoke skipped: JARVISLABS_API_KEY is not set. Set JARVISLABS_API_KEY to run live Jarvis tests.',
    );
    return;
  }

  const provider = createProvider(process.env);
  console.log(`Running LLM smoke test with provider: ${provider.id} (${providerName})...`);

  const fixtures = loadFixtures().slice(0, 10);
  let totalEvaluated = 0;
  let successfulExtractions = 0;
  let totalUngrounded = 0;

  for (const f of fixtures) {
    totalEvaluated++;
    process.stdout.write(`Analyzing fixture ${f.label.id} (${f.label.klass})... `);
    const start = Date.now();
    const res = await extractFields(f.text, { provider });
    const elapsed = Date.now() - start;

    if (res.ok) {
      successfulExtractions++;
      totalUngrounded += res.value.ungroundedFields.length;
      const fCount = Object.keys(res.value.fields).length;
      console.log(
        `OK (${elapsed}ms) - ${fCount} fields extracted, ${res.value.ungroundedFields.length} ungrounded (attempts: ${res.value.attempts})`,
      );
    } else {
      console.log(`FAILED (${elapsed}ms) - Error: ${res.error.kind} (${res.error.message})`);
    }
  }

  console.log('\n--- LLM Smoke Test Summary ---');
  console.log(`Fixtures tested: ${totalEvaluated}`);
  console.log(`Successful extractions: ${successfulExtractions}/${totalEvaluated}`);
  console.log(`Total ungrounded fields dropped: ${totalUngrounded}`);

  // Test explanation on sample finding
  console.log('\nTesting explanation generation...');
  const explainRes = await explainReport(
    {
      outcome: 'unverified',
      band: 'high',
      flags: [
        {
          id: 'payment_demand',
          severity: 'high',
          quote: 'Please pay INR 5,000 for training kit',
          title: 'Payment demanded',
        },
      ],
      actionIds: ['candidate-unverified-serious-payment'],
      language: 'en',
    },
    { provider },
  );

  console.log(`Explanation source: ${explainRes.source} (language: ${explainRes.lang})`);
  console.log(`Summary: ${explainRes.explanation.summary}`);
  console.log(`Next steps: ${explainRes.explanation.nextSteps.join('; ')}`);
}

main().catch((err: unknown) => {
  console.error('LLM smoke test encountered error:', err);
  process.exit(1);
});
