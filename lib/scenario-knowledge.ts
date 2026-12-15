// Curated fictional scenarios. Session creation chooses one; no model invents account facts.
export const SCENARIO_KNOWLEDGE = {
  business: 'Maple Harbor Bank',
  timeZone: 'America/New_York',
  maximumTravelDays: 90,
} as const;
export const BANK_FIXTURES = [
  { label: 'Weekend in Lisbon', customer: { name: 'Alex Morgan', dateOfBirth: '1990-04-22', cardLastFour: '4242' }, city: 'Boston, MA', merchant: 'Cedar Electronics', place: 'Lisbon, Portugal', amount: 286.4, category: 'Electronics', descriptor: 'CDR TECH LISBOA', subscription: 'Harbor Coffee Club', subscriptionDescriptor: 'HCC MEMBERSHIP', subscriptionAmount: 18.5 },
  { label: 'A new subscription', customer: { name: 'Jamie Rivera', dateOfBirth: '1987-09-14', cardLastFour: '7186' }, city: 'Austin, TX', merchant: 'Mesa Music Studio', place: 'Austin, TX', amount: 39, category: 'Subscription', descriptor: 'MMS*MONTHLY', subscription: 'Sunrise Pantry', subscriptionDescriptor: 'SUNPAN BOX', subscriptionAmount: 27 },
  { label: 'City break in Montreal', customer: { name: 'Taylor Brooks', dateOfBirth: '1994-01-30', cardLastFour: '3059' }, city: 'Seattle, WA', merchant: 'Juniper Outfitters', place: 'Montreal, Canada', amount: 164.75, category: 'Outdoor clothing', descriptor: 'JUN OUTFT MTL', subscription: 'Cascadia Coffee Club', subscriptionDescriptor: 'CCC RENEWAL', subscriptionAmount: 21 },
  { label: 'A familiar shop, a different name', customer: { name: 'Casey Chen', dateOfBirth: '1985-06-08', cardLastFour: '8624' }, city: 'Chicago, IL', merchant: 'Oak & Oat Bakery', place: 'Chicago, IL', amount: 32.6, category: 'Food and drink', descriptor: 'OOB HOSPITALITY LLC', subscription: 'Lakefront Reading Club', subscriptionDescriptor: 'LRC DIGITAL', subscriptionAmount: 12.99 },
  { label: 'Unexpected travel purchase', customer: { name: 'Riley Bennett', dateOfBirth: '1992-11-19', cardLastFour: '5913' }, city: 'Denver, CO', merchant: 'Solstice Camera Shop', place: 'Madrid, Spain', amount: 349.9, category: 'Photography', descriptor: 'SOL FOTO MADRID', subscription: 'Summit Fitness Studio', subscriptionDescriptor: 'SFS MEMBER', subscriptionAmount: 45 },
  { label: 'Market day in Portland', customer: { name: 'Jordan Ellis', dateOfBirth: '1989-03-05', cardLastFour: '6478' }, city: 'Portland, OR', merchant: 'Willow Home Goods', place: 'Portland, OR', amount: 87.2, category: 'Home goods', descriptor: 'WHG RETAIL GROUP', subscription: 'Rainy Day Cinema', subscriptionDescriptor: 'RDC STREAM', subscriptionAmount: 14.5 },
] as const;
export type BankFixture = typeof BANK_FIXTURES[number];
export function fixtureTransactions(fixture: BankFixture, createdAt: number) {
  const date = (days: number) => new Intl.DateTimeFormat('en-CA', { timeZone: SCENARIO_KNOWLEDGE.timeZone }).format(new Date(createdAt - days * 86400000));
  const purchase = (id: string, merchant: string, descriptor: string, location: string, amount: number, category: string, days: number, flagged = false) => ({ id, merchant, descriptor, location, amount, category, currency: 'USD' as const, date: date(days), flagged, response: 'unreviewed' as const });
  return [
    purchase('txn-flagged', fixture.merchant, fixture.descriptor, fixture.place, fixture.amount, fixture.category, 0, true),
    purchase('txn-market', 'Neighborhood Market', 'NM GROCERY', fixture.city, 48.25, 'Groceries', 1),
    purchase('txn-subscription', fixture.subscription, fixture.subscriptionDescriptor, fixture.city, fixture.subscriptionAmount, 'Subscription', 2),
    purchase('txn-transit', 'City Transit', 'METRO MOBILE', fixture.city, 7.5, 'Transport', 2),
    purchase('txn-dining', 'Maple Street Kitchen', 'MSK DINING', fixture.city, 62.8, 'Dining', 3),
    purchase('txn-books', 'Paper Lantern Books', 'PLB RETAIL', fixture.city, 24.95, 'Books', 4),
    purchase('txn-fuel', 'Northside Fuel', 'NSF PAYAT PUMP', fixture.city, 41.6, 'Fuel', 5),
  ];
}
