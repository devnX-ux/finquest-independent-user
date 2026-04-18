const COUNTRY_ADAPTERS = {
  LV: {
    name: "Latvia",
    currency: "€",
    pillarName: "3rd Pillar (Trešais pensiju līmenis)",
    taxRebateRate: 0.20,
    povertyLine: 460,
    pensionPortal: "latvija.lv",
    pensionPortalLabel: "Check your balance at latvija.lv",
    defaultRetirementAge: 65,
    peerMedianSave: 23,
    topQuartileSave: 85,
    statFactSource: "Bank of Latvia 2024",
    fundProviders: ["INDEXO", "SEB", "Swedbank", "Citadele"]
  },
  DE: {
    name: "Germany",
    currency: "€",
    pillarName: "Riester-Rente",
    taxRebateRate: 0.25,
    povertyLine: 1250,
    pensionPortal: "deutsche-rentenversicherung.de",
    pensionPortalLabel: "Check your balance at DRV",
    defaultRetirementAge: 67,
    peerMedianSave: 140,
    topQuartileSave: 280,
    statFactSource: "Deutsche Rentenversicherung 2024",
    fundProviders: ["DWS", "Union Investment", "Allianz"]
  },
  GB: {
    name: "United Kingdom",
    currency: "£",
    pillarName: "Workplace Pension / LISA",
    taxRebateRate: 0.20,
    povertyLine: 1100,
    pensionPortal: "gov.uk/check-state-pension",
    pensionPortalLabel: "Check your forecast at gov.uk",
    defaultRetirementAge: 67,
    peerMedianSave: 95,
    topQuartileSave: 220,
    statFactSource: "ONS Wealth Survey 2024",
    fundProviders: ["Nest", "Vanguard", "Legal & General"]
  }
};

if (typeof module !== 'undefined') {
  module.exports = COUNTRY_ADAPTERS;
} else {
  window.COUNTRY_ADAPTERS = COUNTRY_ADAPTERS;
}
