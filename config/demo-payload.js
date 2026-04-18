module.exports = {
  analyst: {
    totalIncome: 2800,
    totalExpenses: 2757,
    totalSavings: 0,
    intro: "Zero euros saved in thirty-one days on a twenty-eight hundred euro income. Marta, you are living on the edge of a cliff.",
    topCategories: [
      { name: "Rent & Housing", amount: 750, percentage: 27 },
      { name: "Food & Dining", amount: 480, percentage: 17 },
      { name: "Bars & Nightlife", amount: 240, percentage: 9 },
      { name: "Transport & Rides", amount: 110, percentage: 4 }
    ],
    insights: [
      { title: "Zero Savings Trajectory", description: "You saved zero euros this month. Your entire income was consumed by lifestyle and fixed costs." },
      { title: "Leakage Alert", description: "You are leaking three hundred and fifty-seven euros monthly — money that is gone before the month ends." },
      { title: "Delivery Dependence", description: "Fourteen Bolt Food orders in one month — averaging six euros each. This is a massive drain on your focus and wallet." },
      { title: "Forgotten Subscriptions", description: "Two Spotify charges found. One gym membership. Zero gym visits detected this month." },
      { title: "Retirement Gap", description: "At this rate: your retirement income is projected at three hundred and twelve euros per month, well below the poverty line." },
      { 
        title: "Your Real Cost to Save", 
        description: "The Latvian government refunds twenty percent of everything you put into a third pillar pension. Saving two hundred and four euros a month actually costs you just one hundred and sixty-three.",
        stat: "€163/month",
        subtext: "State returns €41 via tax rebate — your net cost is €5.43/day",
        highlight: true
      }
    ],
    leakageItems: [
      { name: "Bolt Food", monthly: 87, fv: 228600 },
      { name: "Coffee Shops", monthly: 64, fv: 168100 },
      { name: "Impulse Shopping (Temu)", monthly: 51, fv: 134000 },
      { name: "Bar / Alcohol", monthly: 73, fv: 191800 },
      { name: "Kiosks", monthly: 38, fv: 99900 },
      { name: "Forgotten Subscriptions", monthly: 44, fv: 115600 }
    ],
    totalLeakage: 357,
    totalLeakageFV: 937000,
    suggestedContribution: 204,
    taxRebate: 41,
    netCostPerMonth: 163,
    netCostPerDay: 5.43,
    leakageTableNarration: "Every euro leaking out of your account isn't just gone — it's the pension you won't have. That three hundred and fifty-seven euros a month, redirected, becomes nine hundred and thirty-seven thousand euros by the time you're sixty-five.",
    heatmapNarration: "Look at the pattern. Every single Friday and Saturday — without exception — Marta's spending triples. Weekdays average twelve euros a day. Weekends spike to fifty-two. This isn't random. This is a habit. And habits are the one thing a pension plan can actually fix.",
    emotionalHeatmap: {
      highRiskDays: [5, 6, 12, 13, 19, 20, 26, 27],
      peakHour: "21:00-23:00",
      avgWeekendSpend: 47,
      avgWeekdaySpend: 12,
      dailySpend: [
        8, 11, 9, 7, 52, 61, 14, 12, 8, 6, 10, 47, 58, 9, 11, 7, 13, 8, 43, 55, 12, 9, 8, 11, 7, 49, 62, 10, 8, 6, 4
      ]
    }
  },
  economist: {
    intro: "The opportunity cost of your current habits is staggering. You are sacrificing nearly one million euros of future wealth for small, daily conveniences.",
    dailyBurnRate: 89.26,
    dailyWasteRate: 11.90,
    compoundOpportunityCost: 937000,
    pensionProjection: 312,
    povertyLine: 460,
    povertyGap: 148,
    peerMedianSave: 23,
    topQuartileSave: 85,
    boltRideAvg: 4.20,
    latvijaStat: "Most Latvians have never logged in",
    insight: "Your daily burn of eighty-nine euros is unsustainable. If we redirect just twelve euros a day from your waste categories into an index fund, we solve your retirement gap entirely. Right now, you are on track to retire into poverty with just three hundred twelve euros a month.",
    povertyNarration: "On your current trajectory, your state pension will be three hundred and twelve euros a month. Latvia's official poverty line is four hundred and sixty. That is a hundred and forty-eight euro monthly shortfall — every single month of your retirement. This is not a projection. This is a policy document. The numbers are already written.",
    taxReliefNarration: "Most people don't know this: the Latvian government refunds twenty percent of every euro you put into a third pillar pension through income tax relief. Saving two hundred and four euros a month becomes one hundred and sixty-three after the state's contribution. That is five euros and forty-three cents a day. Less than a Bolt ride. The state is offering to co-fund your retirement. Most people are simply not taking it.",
    peerNarration: "Among twenty-two year olds in Latvia, the median savings rate is twenty-three euros a month. The top quarter saves eighty-five. You are saving zero. That puts you below nine in ten of your peers — not because you earn less, but because the money is leaving before you notice it. That is exactly what we are here to fix.",
    latvijaNarration: "Latvia's pension portal — latvija dot lv — shows every citizen their exact second pillar balance. Updated monthly. Free to access. Most Latvians have never logged in. You check your Revolut four times a day. Your pension: zero times this year. The account exists. The money is growing. You just haven't looked. That ends now."
  },
  strategist: {
    intro: "Marta, we don't need to overthink this. We can fix your trajectory today by redirecting two hundred and four euros into a high-yield pension plan.",
    redirectAmount: 204,
    netCostAfterTax: 163,
    redirectBreakdown: [
      { source: "Bolt Food reduction", amount: 50 },
      { source: "Bar/alcohol reduction", amount: 40 },
      { source: "Cancel duplicate Spotify", amount: 10 },
      { source: "Reduce kiosk visits", amount: 25 },
      { source: "Temu pause", amount: 51 },
      { source: "Coffee reduction", amount: 28 }
    ],
    futureValueAtRedirect: 535800,
    peerMedianFV: 60400,
    topQuartileFV: 223100,
    taxRebate: 41,
    netCostPerDay: 5.43,
    options: [
      { name: "Indexo Jauda", description: "Low-fee index fund pension", type: "Index Fund Pension", highlight: "Best for growth" },
      { name: "Swedbank Dinamika", description: "Trusted bank-managed plan", type: "Bank Plan", highlight: "Conservative" }
    ],
    redirectNarration: "Here is the plan. Not a theory — a specific set of redirections from Marta's actual statement. Cut the Bolt Food habit in half. One less bar night a week. Cancel the second Spotify. Pause Temu for ninety days. That is two hundred and four euros a month. Two hundred and four euros that already exist in her budget — they're just going the wrong direction.",
    commitmentNarration: "Two hundred and four euros. One hundred and sixty-three after the state contributes. Five euros and forty-three cents a day. In forty-three years, that is five hundred and thirty-five thousand, eight hundred euros. Marta doesn't need a pay rise. She doesn't need a second job. She needs one decision. Made today.",
    cta: "I can help you set this up right now. Saving two hundred four euros actually only costs you one hundred sixty-three out of pocket after your tax rebate. Shall we start?"
  },
  behaviorist: {
    behavioralRiskScore: 74,
    impulseTotal: 313,
    needsTotal: 44,
    peakImpulseDay: "Saturday",
    peakImpulseWindow: "21:00–23:00",
    triggerPattern: "Social + late night + weekend",
    reframeStatement: "This is not a willpower problem. This is a visibility problem.",
    reframeNarration: "Seventy-four out of a hundred. That is Marta's behavioural risk score — a measure of how much of her financial leakage is driven not by need, but by pattern. Social triggers. Late nights. Weekends. The same window, every single week, for eight consecutive weekends. This is not a character flaw. This is a design failure — her environment was never designed to make saving easy. Finquest changes the design. That is all it takes."
  }
};
