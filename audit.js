/* Audit numbers shown on the Data page. Edit by hand after an audit; build_site_v2.py does not overwrite this file.
   terms: [term, agreements whose value is materially wrong, agreements checked]. The page works out shares and 95% intervals.
   reread: the second reading of every minimum payment clause (pricing_pipeline/minpay_score_merged.py). before/after = rules right on the sample.
   majors: [quarter, agreements checked, share with an error in a core term]. Set reference to null to drop that paragraph. */
CADB.audit = {
  "updated": "2026-12-22",
  "extraction": "prompt v8c with the December 2026 corrections",
  "extractor": "Claude Haiku 5.5",
  "auditor": "Claude Sonnet 5.5",
  "sample": 398,
  "sampleOf": "agreement texts first filed from 2013 on",
  "terms": [["Minimum payment rule", 10, 398], ["Purchase APR", 4, 398], ["Late fee", 9, 398], ["Annual fee", 6, 398], ["Balance method", 0, 398], ["Grace period offered", 2, 398], ["Any of the six above", 28, 398], ["Other APRs and fees", 42, 398]],
  "eras": [["2013-17", 12, 119], ["2018-21", 9, 118], ["2022-26", 7, 161]],
  "majors": [["2011 Q3", 382, 0.1571], ["2013 Q1", 404, 0.0767], ["2020 Q1", 476, 0.0399], ["2024 Q2", 344, 0.0378], ["2026 Q2", 467, 0.0364]],
  "reread": {"date": "December 2026", "wordings": 20392, "changed": 1612, "sample": 398, "before": 380, "after": 389, "blind": [25, 26]},
  "reference": {"agreements": 55, "errors": 29, "caught": 13}
};
