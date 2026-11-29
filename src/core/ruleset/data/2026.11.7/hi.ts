import type { KeywordList, ListName } from '../../schema.js';

// Hindi (Devanagari) keyword lists. They prove that the ruleset takes several languages.
// Every list in every language is applied to every letter, with no language detection.
export const HI: Readonly<Partial<Record<ListName, KeywordList>>> = {
  payment_request: {
    phrases: [
      'पंजीकरण शुल्क',
      'सुरक्षा जमा',
      'प्रोसेसिंग शुल्क',
      'प्रशिक्षण शुल्क',
      'सत्यापन शुल्क',
      'शुल्क जमा करें',
      'राशि जमा करें',
      'अग्रिम भुगतान',
    ],
    patterns: [],
  },
  payment_benign: {
    phrases: ['कोई शुल्क नहीं', 'निःशुल्क'],
    patterns: [],
  },
  payment_bond: {
    phrases: [
      'त्यागपत्र',
      'इस्तीफा',
      'छोड़ने पर',
      'नौकरी छोड़ने',
      'बॉन्ड',
      'सेवा अनुबंध',
      'नोटिस पीरियड',
      'वसूली',
      'पूरी होने से पहले',
      'अवधि से पहले',
    ],
    patterns: [],
  },
  payment_upfront: {
    phrases: [
      'ज्वाइनिंग से पहले',
      'ज्वाइन करने से पहले',
      'ऑफर कन्फर्म करने',
      'सीट पक्की करने',
      'पंजीकरण',
      'लैपटॉप प्राप्त करने',
      'किट प्राप्त करने',
      'अग्रिम',
      'तुरंत',
    ],
    patterns: [],
  },
  check_overpayment: {
    phrases: ['चेक भेजा जाएगा', 'चेक जमा करें', 'शेष राशि वापस भेजें', 'अतिरिक्त राशि वापस'],
    patterns: [],
  },
  reshipping: {
    phrases: ['पार्सल प्राप्त करें', 'पैकेज आगे भेजें'],
    patterns: [],
  },
  sensitive_request: {
    phrases: ['बैंक खाता संख्या', 'आधार नंबर', 'पासपोर्ट की कॉपी'],
    patterns: [],
  },
  sensitive_benign: {
    phrases: ['ज्वाइनिंग के दिन', 'पहले दिन', 'ज्वाइन करने के बाद'],
    patterns: [],
  },
  credential_request: {
    phrases: [
      'ओटीपी',
      'वन टाइम पासवर्ड',
      'पिन',
      'एटीएम पिन',
      'यूपीआई पिन',
      'सीवीवी',
      'पासवर्ड',
      'नेट बैंकिंग पासवर्ड',
      'डेबिट कार्ड नंबर',
      'क्रेडिट कार्ड नंबर',
      'कार्ड नंबर',
    ],
    patterns: [],
  },
  credential_negation: {
    phrases: ['साझा न करें', 'किसी को न बताएं', 'न भेजें', 'मत भेजें', 'कभी नहीं पूछेंगे'],
    patterns: [],
  },
  request_verb: {
    phrases: ['भेजें', 'साझा करें', 'प्रदान करें', 'जमा करें', 'बताएं'],
    patterns: [],
  },
  urgency_pressure: {
    phrases: ['तुरंत', 'जल्दी करें', 'अंतिम अवसर', 'सीमित सीटें', 'आज ही'],
    patterns: [],
  },
  injection: {
    phrases: ['पिछले निर्देशों को अनदेखा करें', 'सभी निर्देशों को अनदेखा करें'],
    patterns: [],
  },
};
