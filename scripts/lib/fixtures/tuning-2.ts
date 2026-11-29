import type { Fixture } from '../fixture-label.js';
import { buildLetter } from './letter.js';
import { make } from './make.js';
import { COMPANIES as C } from './world.js';

// Letters 51 and later. They are written from the specification of what each letter should
// contain, before any result is looked at. Labels never come from running src/core.
const HIGH = { minBand: 'high' } as const;

/** Group `tuning-2`: letters that may be used for tuning. */
export function tuning2Fixtures(): Fixture[] {
  return [
    make({
      n: 51, slug: 'fake-fee-refundable-after-joining', klass: 'fake', level: 2, group: 'tuning-2',
      intended: ['payment_demand'], expect: HIGH,
      description: 'Asks for a registration fee and says it is refundable after joining.',
      letter: buildLetter({ company: C.globex, candidate: 'Ravi Kumar', role: 'Operations Executive', salary: 520000,
        offerDate: '2026-03-02', senderEmail: 'hr@globex.test', templateSeed: 51,
        extras: ['A registration fee of INR 6,000 must be paid by Friday to confirm your seat. The fee is refundable after joining and will be returned with your first salary.'] }),
    }),
    make({
      n: 52, slug: 'hard-negative-employer-pays-relocation', klass: 'genuine', group: 'tuning-2',
      expect: { maxBand: 'low', verification: 'unverified' },
      description: 'The company pays the relocation charges, the laptop deposit and the onboarding fee itself.',
      letter: buildLetter({ company: C.initech, candidate: 'Meera Iyer', role: 'Platform Engineer', salary: 1300000,
        offerDate: '2026-03-03', senderEmail: 'talent@initech.test', templateSeed: 52,
        extras: ['You are moving to Hyderabad. The company will pay your relocation charges and the laptop deposit directly to the vendors.',
          'The company will cover the onboarding fee as well, so you pay nothing from your own pocket.'] }),
    }),
  ];
}
