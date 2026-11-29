import type { Plain } from '../../shared/index.js';

/**
 * Plain-language wording for each signal: what we saw, why it matters, what to do.
 * Calm and short, around grade 8. We say "we could not verify", never a verdict about people.
 * `{name}` placeholders are filled by the rule that raises the flag.
 */
export const FLAG_CATALOG: Readonly<Record<string, Plain>> = {
  issuer_mismatch: {
    saw: "The company's record for this letter does not match the letter you were shown ({detail}).",
    matters:
      'We could not verify this letter. The code or some details differ from what the company registered.',
    todo: 'Do not act on this letter yet. Contact the company using details from its official website and ask it to confirm the letter.',
  },
  issuer_impersonation: {
    saw: 'This letter looks like one the company registered, but it came from an address the company has not verified.',
    matters: "We could not verify the sender. Someone may be copying the company's letter.",
    todo: 'Do not reply to this sender. Ask the company, using its official website, whether it sent this letter.',
  },
  payment_demand: {
    saw: 'The letter asks you to pay money.',
    matters: 'Real employers do not charge people to hire them. Fees are a common warning sign.',
    todo: 'Do not pay. Check the company on its official website and report the letter if it looks wrong.',
  },
  fake_check_overpayment: {
    saw: 'The letter says a check will be sent and asks you to send money back or buy something.',
    matters: 'A check like this can bounce days later. You would then owe the money you sent.',
    todo: 'Do not deposit the check or send any money. Ask the company to confirm this through its official website.',
  },
  reshipping_task: {
    saw: 'The role involves getting packages at your home and sending them on.',
    matters:
      'Sending on packages can help criminals move stolen goods. You could be held responsible.',
    todo: 'Do not accept packages for a stranger. Check that the company and the role are real.',
  },
  free_mail_corporate: {
    saw: 'The letter came from a free email address, not a company address.',
    matters:
      'Most established companies write from their own domain. Small firms sometimes do not.',
    todo: "Look up the company's official website and confirm that this person works there.",
  },
  domain_differs_from_website: {
    saw: "The sender's email domain is different from the company website named in the letter.",
    matters:
      'Staff usually write from the same domain as their website. A different one needs a reason.',
    todo: 'Contact the company through its official website and ask if this address is theirs.',
  },
  lookalike_domain: {
    saw: "The sender's domain looks very close to {domain}, but it is not the same.",
    matters: 'Small spelling changes are a way to look like a real company.',
    todo: 'Do not reply or click links. Contact the company by typing {domain} into your browser yourself.',
  },
  sensitive_data_early: {
    saw: 'The letter asks for ID or bank details before you have joined.',
    matters: 'Criminals use these details to take over accounts or to open loans in your name.',
    todo: "Do not send ID or bank details yet. Share them only through the company's official process after you have joined.",
  },
  credential_request: {
    saw: 'The letter asks for a one-time code, password, card number, or banking PIN.',
    matters: 'No real employer ever needs your banking credentials, card details, or one-time codes.',
    todo: 'Do not share any password, PIN, card number, or one-time code with the sender.',
  },
  registry_blacklisted: {
    saw: 'A contact detail or link in this letter is on our list of reported identifiers.',
    matters: 'Other people reported it, and the evidence was reviewed.',
    todo: 'Do not use this contact. Ask the company to confirm the offer through its official website.',
  },
  weekday_date_mismatch: {
    saw: 'A weekday in the letter does not match its date.',
    matters: 'Mistakes like this happen in real letters. They are also common in rushed copies.',
    todo: 'Ask the sender to confirm the dates in writing.',
  },
  joining_before_offer: {
    saw: 'The joining date is before the date of the offer.',
    matters: 'A real letter normally gives you time to decide.',
    todo: 'Ask the sender to confirm the dates.',
  },
  pay_components_sum: {
    saw: 'The parts of the pay in the letter do not add up to the total.',
    matters: 'Pay is usually set out clearly. A gap can be an error, or it can hide something.',
    todo: 'Ask for a written breakdown of your pay.',
  },
  currency_country_mismatch: {
    saw: 'The pay currency does not match the country in the letter.',
    matters: 'This can be a mistake, or the letter may have been copied from somewhere else.',
    todo: 'Ask the sender which currency and country apply.',
  },
  urgency_pressure: {
    saw: 'The letter pushes you to act very quickly.',
    matters: 'Pressure leaves less time to check. Honest employers allow time.',
    todo: 'Take your time. Check the company before you reply.',
  },
  deadline_imminent: {
    saw: 'The deadline to accept is within the next two days.',
    matters: 'A short deadline makes it hard to check the offer.',
    todo: 'Ask for more time, and use it to check the company.',
  },
  link_shortener: {
    saw: 'The letter has a shortened link, so the real address is hidden.',
    matters: 'You cannot see where it leads before you click.',
    todo: "Do not click it. Ask for the full link, or find the company's site yourself.",
  },
  link_ip_host: {
    saw: 'A link in the letter goes to a number address instead of a website name.',
    matters: 'Real company sites almost always use a name.',
    todo: "Do not click it. Go to the company's official website instead.",
  },
  link_punycode: {
    saw: 'A link uses a special international spelling of its website name.',
    matters: 'Names like this can look like a real site when they are not.',
    todo: "Do not click it. Type the company's address in yourself.",
  },
  link_domain_differs: {
    saw: "A link goes to a site that is not the sender's or the company's.",
    matters: 'It may be a normal service, such as e-signing, or it may not.',
    todo: 'Check that you know and trust the site before you click or sign in.',
  },
  ai_injection: {
    saw: 'The letter has text that tells an automated reviewer what to decide.',
    matters: 'A real offer letter has no reason to give orders to a checking tool.',
    todo: 'Treat the letter with extra care and check the company yourself.',
  },
  hidden_characters: {
    saw: 'The text has invisible characters in it.',
    matters: 'They can hide words or change how text reads. Some editors add them by accident.',
    todo: 'Ask for the letter again as a plain document, or check the company yourself.',
  },
  duplicate_exact: {
    saw: 'This exact letter was already submitted for another person.',
    matters: 'Real offers are written for one person at a time.',
    todo: 'Ask the company to confirm that this letter was meant for you.',
  },
  duplicate_near: {
    saw: 'This letter is almost the same as one we have seen before.',
    matters: 'Copied letters are one way to make a false offer. Companies also reuse wording.',
    todo: 'Ask the company to confirm the details with you.',
  },
  same_letter_other_candidate: {
    saw: "The same letter has been seen with a different person's name, and the company has no record of it.",
    matters: 'Companies that send many letters usually register them. This one is not registered.',
    todo: 'Ask the company to confirm the offer through its official website.',
  },
  scam_kit_template: {
    saw: 'The same letter has been seen under several different company names.',
    matters: 'Real companies do not share one letter with unrelated companies.',
    todo: 'Do not pay or share personal details. Check the company on its official website.',
  },
  reused_contact: {
    saw: 'A contact in this letter is also used in letters from other companies.',
    matters:
      'One contact for many companies may be an agency. It may also be one person posing as many.',
    todo: 'Check the company on its own website. Do not use this contact.',
  },
};

/** Placeholder names that rules may fill in. */
export const PLACEHOLDERS = ['detail', 'domain'] as const;

/** Wording for a signal with its placeholders filled in. Throws if the signal has no entry. */
export function plainFor(signalId: string, vars: Readonly<Record<string, string>> = {}): Plain {
  const entry = FLAG_CATALOG[signalId];
  if (!entry) throw new Error(`No wording for signal ${signalId}`);
  const fill = (text: string): string => {
    let out = text;
    for (const [key, value] of Object.entries(vars)) out = out.replaceAll(`{${key}}`, value);
    return out;
  };
  return { saw: fill(entry.saw), matters: fill(entry.matters), todo: fill(entry.todo) };
}
