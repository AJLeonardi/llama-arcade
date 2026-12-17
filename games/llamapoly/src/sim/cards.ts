// The two card piles: 🍀 Lucky Llama and 🌾 Hay Bale. 16 cards each, shuffled at the start.
// A card goes back under its pile after it's used, except "Get out of the Pen free", which the
// player keeps until they use it.

export type Deck = 'lucky' | 'hay';

export type Effect =
  | { t: 'goto'; to: number } // move forward to this space (collect $200 if you pass Start)
  | { t: 'nearest'; kind: 'train' | 'util' } // train: pay double rent; power: pay 10× a new roll
  | { t: 'back'; n: number }
  | { t: 'pen' }
  | { t: 'free' } // get out of the Pen free
  | { t: 'money'; amount: number } // + you get it from the bank, − you pay the bank
  | { t: 'each'; amount: number } // + every other player pays you, − you pay every other player
  | { t: 'repairs'; house: number; hotel: number };

export interface Card {
  text: string;
  fx: Effect;
}

export const CARDS: Record<Deck, Card[]> = {
  lucky: [
    { text: 'Zoom to Start! Collect $200.', fx: { t: 'goto', to: 0 } },
    { text: 'Take a trip to Llama Palace.', fx: { t: 'goto', to: 39 } },
    { text: 'Go play in Fuzzy Field. If you pass Start, collect $200.', fx: { t: 'goto', to: 24 } },
    { text: 'Visit Alpaca Avenue. If you pass Start, collect $200.', fx: { t: 'goto', to: 11 } },
    { text: 'Hop on the nearest train! If someone owns it, pay them double.', fx: { t: 'nearest', kind: 'train' } },
    { text: 'Hop on the nearest train! If someone owns it, pay them double.', fx: { t: 'nearest', kind: 'train' } },
    { text: 'Go to the nearest power place. If someone owns it, roll and pay 10× the dice.', fx: { t: 'nearest', kind: 'util' } },
    { text: 'The bank gives you a wool bonus! Collect $50.', fx: { t: 'money', amount: 50 } },
    { text: 'Get out of the Pen free! Keep this card until you need it.', fx: { t: 'free' } },
    { text: 'Oops, wrong way! Go back 3 spaces.', fx: { t: 'back', n: 3 } },
    { text: 'Go straight to the Llama Pen! Do not pass Start.', fx: { t: 'pen' } },
    { text: 'Fix your fences: pay $25 for each house and $100 for each hotel.', fx: { t: 'repairs', house: 25, hotel: 100 } },
    { text: 'Too fast on your scooter! Pay $15.', fx: { t: 'money', amount: -15 } },
    { text: 'Ride the Llama Express! If you pass Start, collect $200.', fx: { t: 'goto', to: 5 } },
    { text: "You're the boss llama today! Pay each llama $50.", fx: { t: 'each', amount: -50 } },
    { text: 'Your hay barn pays off! Collect $150.', fx: { t: 'money', amount: 150 } },
  ],
  hay: [
    { text: 'Zoom to Start! Collect $200.', fx: { t: 'goto', to: 0 } },
    { text: 'The bank made a mistake, in your favour! Collect $200.', fx: { t: 'money', amount: 200 } },
    { text: 'Llama vet check-up. Pay $50.', fx: { t: 'money', amount: -50 } },
    { text: 'You sold some wool socks! Collect $50.', fx: { t: 'money', amount: 50 } },
    { text: 'Get out of the Pen free! Keep this card until you need it.', fx: { t: 'free' } },
    { text: 'Go straight to the Llama Pen! Do not pass Start.', fx: { t: 'pen' } },
    { text: 'Big hay harvest! Collect $100.', fx: { t: 'money', amount: 100 } },
    { text: 'Hay tax refund. Collect $20.', fx: { t: 'money', amount: 20 } },
    { text: "It's your birthday! Every llama gives you $10.", fx: { t: 'each', amount: 10 } },
    { text: 'Your piggy bank is full! Collect $100.', fx: { t: 'money', amount: 100 } },
    { text: 'Fancy llama spa day. Pay $100.', fx: { t: 'money', amount: -100 } },
    { text: 'Llama school trip. Pay $50.', fx: { t: 'money', amount: -50 } },
    { text: 'You helped a farmer. Collect $25.', fx: { t: 'money', amount: 25 } },
    { text: 'The road needs fixing: pay $40 for each house and $115 for each hotel.', fx: { t: 'repairs', house: 40, hotel: 115 } },
    { text: 'Second prize in the Cutest Llama contest! Collect $10.', fx: { t: 'money', amount: 10 } },
    { text: 'Great-grandllama left you a gift. Collect $100.', fx: { t: 'money', amount: 100 } },
  ],
};

export const FREE_CARD: Record<Deck, number> = {
  lucky: CARDS.lucky.findIndex((c) => c.fx.t === 'free'),
  hay: CARDS.hay.findIndex((c) => c.fx.t === 'free'),
};
