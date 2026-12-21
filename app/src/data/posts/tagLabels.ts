/**
 * The names of the tags that research posts and published reports carry. The
 * website and app v3 both show them, so this module imports nothing.
 */

export type TagLabels = Record<string, string>;

// Topic labels
export const topicLabels: TagLabels = {
  featured: 'Featured',
  impact: 'Impact',
  policy: 'Policy analysis',
  technical: 'Technical report',
  api: 'API',
  'benefit-access': 'Benefit access',
  reconciliation: 'Reconciliation',
  '2024-election': '2024 Election',
  ai: 'AI',
  'april-fools': 'April Fools',
  'autumn-budget': 'Autumn Budget',
  'behavioral-responses': 'Behavioral responses',
  benefit: 'Benefits',
  'child-tax-credit': 'Child Tax Credit',
  conferences: 'Conferences',
  data: 'Data',
  'donald-trump': 'Donald Trump',
  election: 'Election',
  event: 'Events',
  giving: 'Giving',
  healthcare: 'Healthcare',
  inflation: 'Inflation',
  interactives: 'Interactives',
  'kamala-harris': 'Kamala Harris',
  louisiana: 'Louisiana',
  minnesota: 'Minnesota',
  org: 'Organization',
  tariffs: 'Tariffs',
  tax: 'Tax',
  technology: 'Technology',
  vat: 'VAT',
  'year-in-review': 'Year in review',
};

const countryVariantTags: Record<string, Record<string, string>> = {
  'behavioral-responses': {
    uk: 'Behavioural responses',
    default: 'Behavioral responses',
  },
  org: {
    uk: 'Organisation',
    default: 'Organization',
  },
};

export function getTopicLabel(tag: string, countryId: string): string {
  const variants = countryVariantTags[tag];
  if (variants) {
    return variants[countryId] || variants.default;
  }
  return topicLabels[tag] || tag;
}

// Location labels
export const locationLabels: TagLabels = {
  ca: 'Canada',
  us: 'United States',
  uk: 'United Kingdom',
  global: 'Global',
  ng: 'Nigeria',
  'us-dc': 'District of Columbia',
  'us-ak': 'Alaska',
  'us-al': 'Alabama',
  'us-ar': 'Arkansas',
  'us-az': 'Arizona',
  'us-ca': 'California',
  'us-co': 'Colorado',
  'us-ct': 'Connecticut',
  'us-de': 'Delaware',
  'us-fl': 'Florida',
  'us-ga': 'Georgia',
  'us-hi': 'Hawaii',
  'us-ia': 'Iowa',
  'us-id': 'Idaho',
  'us-il': 'Illinois',
  'us-in': 'Indiana',
  'us-ks': 'Kansas',
  'us-ky': 'Kentucky',
  'us-la': 'Louisiana',
  'us-ma': 'Massachusetts',
  'us-md': 'Maryland',
  'us-me': 'Maine',
  'us-mi': 'Michigan',
  'us-mn': 'Minnesota',
  'us-mo': 'Missouri',
  'us-ms': 'Mississippi',
  'us-mt': 'Montana',
  'us-nc': 'North Carolina',
  'us-nd': 'North Dakota',
  'us-ne': 'Nebraska',
  'us-nh': 'New Hampshire',
  'us-nj': 'New Jersey',
  'us-nm': 'New Mexico',
  'us-nv': 'Nevada',
  'us-ny': 'New York',
  'us-ny-nyc': 'New York City',
  'us-oh': 'Ohio',
  'us-ok': 'Oklahoma',
  'us-or': 'Oregon',
  'us-pa': 'Pennsylvania',
  'us-ri': 'Rhode Island',
  'us-sc': 'South Carolina',
  'us-sd': 'South Dakota',
  'us-tn': 'Tennessee',
  'us-tx': 'Texas',
  'us-ut': 'Utah',
  'us-va': 'Virginia',
  'us-vt': 'Vermont',
  'us-wa': 'Washington',
  'us-wi': 'Wisconsin',
  'us-wv': 'West Virginia',
  'us-wy': 'Wyoming',
};
