/* Curated current Set 19.2b meta snapshot for simulator bots. Sources and limitations are stored with the data. */
window.TFT_BOT_META = {
  "schemaVersion": 1,
  "set": 19,
  "basePatch": "19.2",
  "effectivePatch": "19.2b",
  "hotfixDate": "2026-12-18",
  "collectedAt": "2026-12-21",
  "region": "WORLD",
  "opgg": {
    "url": "https://op.gg/tft/meta-trends/comps",
    "rank": "PLATINUM+",
    "window": "최근 3일",
    "analyzedBoards": 2286688,
    "method": "완성 보드뿐 아니라 핵심 유닛을 기반으로 미완성 조합도 분류하는 OP.GG 메타 지표"
  },
  "metaTft": {
    "url": "https://www.metatft.com/pro-comps",
    "kind": "Pro Meta Comps",
    "curation": "Sologesang"
  },
  "lolchess": {
    "url": "https://lolchess.gg/meta",
    "kind": "19.2b 메타 덱 목록·순위 교차 확인"
  },
  "status": "current-meta-snapshot",
  "limitations": [
    "세 사이트의 원본 전체 API/랭크 매치 원시 데이터를 복제한 것이 아니라, 2026-12-21 공개 페이지에서 확인 가능한 조합·통계·아이템 빌드를 수동 정리한 요약 데이터.",
    "OP.GG의 2,286,688은 페이지 전체 분석 보드 수이며 개별 덱 표본 수가 아님.",
    "MetaTFT의 Pro 티어는 통계 등급과 다른 전문가 큐레이션 값이므로 OP.GG 평균 등수·TOP4·픽률과 따로 보존함.",
    "LoLCHESS.GG는 메타 목록의 교차 확인에 사용했으며, 개별 조합의 수치를 별도로 제공하지 않음."
  ],
  "sourceUrls": [
    "https://lolchess.gg/meta",
    "https://www.metatft.com/pro-comps",
    "https://op.gg/tft/meta-trends/comps"
  ],
  "decks": [
    {
      "id": "ashe-juggernaut-roll6",
      "name": "Juggernaut Ashe",
      "nameKo": "저그너트 애쉬",
      "tier": "A",
      "metaTier": "A",
      "style": "roll_6",
      "styleGroup": "reroll",
      "carries": [
        "ashe",
        "lulu"
      ],
      "units": [
        {
          "champ": "ashe",
          "star": 2,
          "items": [
            "deathblade",
            "infinity-edge",
            "last-whisper"
          ]
        },
        {
          "champ": "annie",
          "star": 2,
          "items": [
            "gargoyle-stoneplate",
            "spirit-visage",
            "crownguard"
          ]
        },
        {
          "champ": "lulu",
          "star": 2,
          "items": [
            "spear-of-shojin",
            "archangels-staff",
            "blue-buff"
          ]
        },
        {
          "champ": "taric",
          "star": 2,
          "items": []
        },
        {
          "champ": "zac",
          "star": 2,
          "items": []
        },
        {
          "champ": "syndra",
          "star": 2,
          "items": []
        },
        {
          "champ": "ziggs",
          "star": 2,
          "items": []
        },
        {
          "champ": "yorick",
          "star": 2,
          "items": []
        }
      ],
      "final": [
        {
          "champ": "ashe",
          "items": [
            "deathblade",
            "infinity-edge",
            "last-whisper"
          ]
        },
        {
          "champ": "annie",
          "items": [
            "gargoyle-stoneplate",
            "spirit-visage",
            "crownguard"
          ]
        },
        {
          "champ": "lulu",
          "items": [
            "spear-of-shojin",
            "archangels-staff",
            "blue-buff"
          ]
        },
        {
          "champ": "taric",
          "items": []
        },
        {
          "champ": "zac",
          "items": []
        },
        {
          "champ": "syndra",
          "items": []
        },
        {
          "champ": "ziggs",
          "items": []
        },
        {
          "champ": "yorick",
          "items": []
        }
      ],
      "levels": {},
      "levelTiming": {
        "2": "1.3",
        "3": "1.4",
        "4": "2.3",
        "5": "3.1",
        "6": "3.2",
        "7": "5.1"
      },
      "rollRounds": [
        "3.2",
        "3.3",
        "3.4",
        "4.1"
      ],
      "unitStats": {
        "ashe": {
          "top": [
            {
              "item": "deathblade"
            },
            {
              "item": "infinity-edge"
            },
            {
              "item": "last-whisper"
            }
          ]
        },
        "lulu": {
          "top": [
            {
              "item": "spear-of-shojin"
            },
            {
              "item": "archangels-staff"
            },
            {
              "item": "blue-buff"
            }
          ]
        },
        "annie": {
          "top": [
            {
              "item": "gargoyle-stoneplate"
            },
            {
              "item": "spirit-visage"
            },
            {
              "item": "crownguard"
            }
          ]
        }
      },
      "avgPlace": 4.17,
      "top4": 0.58,
      "win": 0.097,
      "pick": 0.0026,
      "pickPct": 0.26,
      "sourceCoverage": [
        "OP.GG",
        "MetaTFT",
        "LoLCHESS.GG"
      ],
      "statSource": "OP.GG Set 19.2b · Platinum+ · 최근 3일",
      "notes": null
    },
    {
      "id": "mordekaiser-pentakill-fast9",
      "name": "Pentakill Mordekaiser",
      "nameKo": "펜타킬 모데카이저",
      "tier": null,
      "metaTier": null,
      "style": "fast_9",
      "styleGroup": "fast",
      "carries": [
        "mordekaiser",
        "mel"
      ],
      "units": [
        {
          "champ": "mordekaiser",
          "star": 2,
          "items": []
        },
        {
          "champ": "mel",
          "star": 2,
          "items": []
        },
        {
          "champ": "yorick",
          "star": 2,
          "items": []
        },
        {
          "champ": "garen",
          "star": 2,
          "items": []
        },
        {
          "champ": "olaf",
          "star": 2,
          "items": []
        },
        {
          "champ": "nidalee",
          "star": 2,
          "items": []
        },
        {
          "champ": "rell",
          "star": 2,
          "items": []
        },
        {
          "champ": "viego",
          "star": 2,
          "items": []
        },
        {
          "champ": "karthus",
          "star": 2,
          "items": []
        }
      ],
      "final": [
        {
          "champ": "mordekaiser",
          "items": []
        },
        {
          "champ": "mel",
          "items": []
        },
        {
          "champ": "yorick",
          "items": []
        },
        {
          "champ": "garen",
          "items": []
        },
        {
          "champ": "olaf",
          "items": []
        },
        {
          "champ": "nidalee",
          "items": []
        },
        {
          "champ": "rell",
          "items": []
        },
        {
          "champ": "viego",
          "items": []
        },
        {
          "champ": "karthus",
          "items": []
        }
      ],
      "levels": {},
      "levelTiming": {
        "2": "1.3",
        "3": "1.4",
        "4": "2.1",
        "5": "2.5",
        "6": "3.2",
        "7": "4.1",
        "8": "4.2",
        "9": "5.2"
      },
      "rollRounds": [
        "4.2",
        "5.1"
      ],
      "unitStats": {},
      "avgPlace": 4.19,
      "top4": 0.5502,
      "win": 0.1455,
      "pick": 0.0023,
      "pickPct": 0.23,
      "sourceCoverage": [
        "OP.GG",
        "LoLCHESS.GG"
      ],
      "statSource": "OP.GG Set 19.2b · Platinum+ · 최근 3일",
      "notes": null
    },
    {
      "id": "draven-kaisa-illbeats-roll7",
      "name": "Illbeats Draven / Kai'Sa",
      "nameKo": "일비츠 드레이븐·카이사",
      "tier": "A",
      "metaTier": "A",
      "style": "roll_7",
      "styleGroup": "reroll",
      "carries": [
        "draven",
        "kai-sa"
      ],
      "units": [
        {
          "champ": "draven",
          "star": 2,
          "items": []
        },
        {
          "champ": "kai-sa",
          "star": 2,
          "items": [
            "guinsoos-rageblade",
            "krakens-fury",
            "hextech-gunblade"
          ]
        },
        {
          "champ": "braum",
          "star": 2,
          "items": []
        },
        {
          "champ": "swain",
          "star": 2,
          "items": []
        },
        {
          "champ": "vayne",
          "star": 2,
          "items": []
        },
        {
          "champ": "illaoi",
          "star": 2,
          "items": []
        },
        {
          "champ": "olaf",
          "star": 2,
          "items": []
        }
      ],
      "final": [
        {
          "champ": "draven",
          "items": []
        },
        {
          "champ": "kai-sa",
          "items": [
            "guinsoos-rageblade",
            "krakens-fury",
            "hextech-gunblade"
          ]
        },
        {
          "champ": "braum",
          "items": []
        },
        {
          "champ": "swain",
          "items": []
        },
        {
          "champ": "vayne",
          "items": []
        },
        {
          "champ": "illaoi",
          "items": []
        },
        {
          "champ": "olaf",
          "items": []
        }
      ],
      "levels": {},
      "levelTiming": {
        "2": "1.3",
        "3": "1.4",
        "4": "2.1",
        "5": "2.5",
        "6": "3.2",
        "7": "4.1",
        "8": "5.2"
      },
      "rollRounds": [
        "3.2",
        "3.3",
        "3.4",
        "4.1"
      ],
      "unitStats": {
        "kai-sa": {
          "top": [
            {
              "item": "guinsoos-rageblade"
            },
            {
              "item": "krakens-fury"
            },
            {
              "item": "hextech-gunblade"
            }
          ]
        }
      },
      "avgPlace": 4.26,
      "top4": 0.5345,
      "win": 0.1644,
      "pick": 0.0048,
      "pickPct": 0.48,
      "sourceCoverage": [
        "OP.GG",
        "MetaTFT",
        "LoLCHESS.GG"
      ],
      "statSource": "OP.GG Set 19.2b · Platinum+ · 최근 3일",
      "notes": null
    },
    {
      "id": "jhin-classical-fast8",
      "name": "Classical Jhin",
      "nameKo": "클래시컬 진",
      "tier": "A",
      "metaTier": "A",
      "style": "fast_8",
      "styleGroup": "fast",
      "carries": [
        "jhin"
      ],
      "units": [
        {
          "champ": "jhin",
          "star": 2,
          "items": [
            "deathblade",
            "infinity-edge",
            "last-whisper"
          ]
        },
        {
          "champ": "thresh",
          "star": 2,
          "items": [
            "gargoyle-stoneplate",
            "crownguard",
            "spirit-visage"
          ]
        },
        {
          "champ": "vladimir",
          "star": 2,
          "items": [
            "morellonomicon"
          ]
        },
        {
          "champ": "mel",
          "star": 2,
          "items": []
        },
        {
          "champ": "galio",
          "star": 2,
          "items": []
        },
        {
          "champ": "k-sante",
          "star": 2,
          "items": []
        },
        {
          "champ": "nasus",
          "star": 2,
          "items": []
        },
        {
          "champ": "lucian",
          "star": 2,
          "items": []
        },
        {
          "champ": "smeech",
          "star": 2,
          "items": []
        }
      ],
      "final": [
        {
          "champ": "jhin",
          "items": [
            "deathblade",
            "infinity-edge",
            "last-whisper"
          ]
        },
        {
          "champ": "thresh",
          "items": [
            "gargoyle-stoneplate",
            "crownguard",
            "spirit-visage"
          ]
        },
        {
          "champ": "vladimir",
          "items": [
            "morellonomicon"
          ]
        },
        {
          "champ": "mel",
          "items": []
        },
        {
          "champ": "galio",
          "items": []
        },
        {
          "champ": "k-sante",
          "items": []
        },
        {
          "champ": "nasus",
          "items": []
        },
        {
          "champ": "lucian",
          "items": []
        },
        {
          "champ": "smeech",
          "items": []
        }
      ],
      "levels": {},
      "levelTiming": {
        "2": "1.3",
        "3": "1.4",
        "4": "2.1",
        "5": "2.5",
        "6": "3.2",
        "7": "4.1",
        "8": "4.2"
      },
      "rollRounds": [
        "4.2",
        "5.1"
      ],
      "unitStats": {
        "jhin": {
          "top": [
            {
              "item": "deathblade"
            },
            {
              "item": "infinity-edge"
            },
            {
              "item": "last-whisper"
            }
          ]
        },
        "thresh": {
          "top": [
            {
              "item": "gargoyle-stoneplate"
            },
            {
              "item": "crownguard"
            },
            {
              "item": "spirit-visage"
            }
          ]
        },
        "vladimir": {
          "top": [
            {
              "item": "morellonomicon"
            }
          ]
        }
      },
      "avgPlace": 4.26,
      "top4": 0.5415,
      "win": 0.1499,
      "pick": 0.0056,
      "pickPct": 0.56,
      "sourceCoverage": [
        "OP.GG",
        "MetaTFT"
      ],
      "statSource": "OP.GG Set 19.2b · Platinum+ · 최근 3일",
      "notes": null
    },
    {
      "id": "kayle-swiftstriker-fast8",
      "name": "Swiftstriker Kayle",
      "nameKo": "기동타격대 케일",
      "tier": "S",
      "metaTier": "S",
      "style": "fast_8",
      "styleGroup": "fast",
      "carries": [
        "kayle"
      ],
      "units": [
        {
          "champ": "kayle",
          "star": 2,
          "items": [
            "guinsoos-rageblade",
            "jeweled-gauntlet",
            "strikers-flail"
          ]
        },
        {
          "champ": "yorick",
          "star": 2,
          "items": [
            "gargoyle-stoneplate",
            "spirit-visage",
            "crownguard"
          ]
        },
        {
          "champ": "locke",
          "star": 2,
          "items": []
        },
        {
          "champ": "mel",
          "star": 2,
          "items": [
            "void-staff",
            "morellonomicon",
            "spear-of-shojin"
          ]
        },
        {
          "champ": "galio",
          "star": 2,
          "items": []
        },
        {
          "champ": "bard",
          "star": 2,
          "items": []
        },
        {
          "champ": "swain",
          "star": 2,
          "items": []
        },
        {
          "champ": "olaf",
          "star": 2,
          "items": []
        },
        {
          "champ": "smeech",
          "star": 2,
          "items": []
        }
      ],
      "final": [
        {
          "champ": "kayle",
          "items": [
            "guinsoos-rageblade",
            "jeweled-gauntlet",
            "strikers-flail"
          ]
        },
        {
          "champ": "yorick",
          "items": [
            "gargoyle-stoneplate",
            "spirit-visage",
            "crownguard"
          ]
        },
        {
          "champ": "locke",
          "items": []
        },
        {
          "champ": "mel",
          "items": [
            "void-staff",
            "morellonomicon",
            "spear-of-shojin"
          ]
        },
        {
          "champ": "galio",
          "items": []
        },
        {
          "champ": "bard",
          "items": []
        },
        {
          "champ": "swain",
          "items": []
        },
        {
          "champ": "olaf",
          "items": []
        },
        {
          "champ": "smeech",
          "items": []
        }
      ],
      "levels": {},
      "levelTiming": {
        "2": "1.3",
        "3": "1.4",
        "4": "2.1",
        "5": "2.5",
        "6": "3.2",
        "7": "4.1",
        "8": "4.2"
      },
      "rollRounds": [
        "4.2",
        "5.1"
      ],
      "unitStats": {
        "kayle": {
          "top": [
            {
              "item": "guinsoos-rageblade"
            },
            {
              "item": "jeweled-gauntlet"
            },
            {
              "item": "strikers-flail"
            }
          ]
        },
        "yorick": {
          "top": [
            {
              "item": "gargoyle-stoneplate"
            },
            {
              "item": "spirit-visage"
            },
            {
              "item": "crownguard"
            }
          ]
        },
        "mel": {
          "top": [
            {
              "item": "void-staff"
            },
            {
              "item": "morellonomicon"
            },
            {
              "item": "spear-of-shojin"
            }
          ]
        }
      },
      "avgPlace": 4.27,
      "top4": 0.5569,
      "win": 0.0935,
      "pick": 0.0041,
      "pickPct": 0.41,
      "sourceCoverage": [
        "OP.GG",
        "MetaTFT",
        "LoLCHESS.GG"
      ],
      "statSource": "OP.GG Set 19.2b · Platinum+ · 최근 3일",
      "notes": null
    },
    {
      "id": "qiyana-renegade-roll6",
      "name": "Renegade Qiyana",
      "nameKo": "무법자 키아나",
      "tier": "A",
      "metaTier": "A",
      "style": "roll_6",
      "styleGroup": "reroll",
      "carries": [
        "qiyana"
      ],
      "units": [
        {
          "champ": "qiyana",
          "star": 2,
          "items": [
            "edge-of-night",
            "hand-of-justice",
            "deathblade"
          ]
        },
        {
          "champ": "gragas",
          "star": 2,
          "items": [
            "gargoyle-stoneplate",
            "spirit-visage",
            "crownguard"
          ]
        },
        {
          "champ": "evelynn",
          "star": 2,
          "items": [
            "hand-of-justice"
          ]
        },
        {
          "champ": "graves",
          "star": 2,
          "items": []
        },
        {
          "champ": "ekko",
          "star": 2,
          "items": []
        },
        {
          "champ": "k-sante",
          "star": 2,
          "items": []
        },
        {
          "champ": "kennen",
          "star": 2,
          "items": []
        },
        {
          "champ": "pyke",
          "star": 2,
          "items": []
        }
      ],
      "final": [
        {
          "champ": "qiyana",
          "items": [
            "edge-of-night",
            "hand-of-justice",
            "deathblade"
          ]
        },
        {
          "champ": "gragas",
          "items": [
            "gargoyle-stoneplate",
            "spirit-visage",
            "crownguard"
          ]
        },
        {
          "champ": "evelynn",
          "items": [
            "hand-of-justice"
          ]
        },
        {
          "champ": "graves",
          "items": []
        },
        {
          "champ": "ekko",
          "items": []
        },
        {
          "champ": "k-sante",
          "items": []
        },
        {
          "champ": "kennen",
          "items": []
        },
        {
          "champ": "pyke",
          "items": []
        }
      ],
      "levels": {},
      "levelTiming": {
        "2": "1.3",
        "3": "1.4",
        "4": "2.3",
        "5": "3.1",
        "6": "3.2",
        "7": "5.1"
      },
      "rollRounds": [
        "3.2",
        "3.3",
        "3.4",
        "4.1"
      ],
      "unitStats": {
        "qiyana": {
          "top": [
            {
              "item": "edge-of-night"
            },
            {
              "item": "hand-of-justice"
            },
            {
              "item": "deathblade"
            }
          ]
        },
        "gragas": {
          "top": [
            {
              "item": "gargoyle-stoneplate"
            },
            {
              "item": "spirit-visage"
            },
            {
              "item": "crownguard"
            }
          ]
        },
        "evelynn": {
          "top": [
            {
              "item": "hand-of-justice"
            }
          ]
        }
      },
      "avgPlace": 4.28,
      "top4": 0.5478,
      "win": 0.1272,
      "pick": 0.0044,
      "pickPct": 0.44,
      "sourceCoverage": [
        "OP.GG",
        "MetaTFT",
        "LoLCHESS.GG"
      ],
      "statSource": "OP.GG Set 19.2b · Platinum+ · 최근 3일",
      "notes": null
    },
    {
      "id": "jax-bodyguard-roll6",
      "name": "Bodyguard Jax",
      "nameKo": "경호대 잭스",
      "tier": "A",
      "metaTier": "A",
      "style": "roll_6",
      "styleGroup": "reroll",
      "carries": [
        "jax"
      ],
      "units": [
        {
          "champ": "jax",
          "star": 2,
          "items": [
            "titans-resolve",
            "bloodthirster",
            "spear-of-shojin"
          ]
        },
        {
          "champ": "seraphine",
          "star": 2,
          "items": [
            "morellonomicon"
          ]
        },
        {
          "champ": "nasus",
          "star": 2,
          "items": [
            "crownguard",
            "spirit-visage",
            "gargoyle-stoneplate"
          ]
        },
        {
          "champ": "lillia",
          "star": 2,
          "items": []
        },
        {
          "champ": "kennen",
          "star": 2,
          "items": []
        },
        {
          "champ": "leona",
          "star": 2,
          "items": []
        },
        {
          "champ": "k-sante",
          "star": 2,
          "items": []
        },
        {
          "champ": "vi",
          "star": 2,
          "items": []
        }
      ],
      "final": [
        {
          "champ": "jax",
          "items": [
            "titans-resolve",
            "bloodthirster",
            "spear-of-shojin"
          ]
        },
        {
          "champ": "seraphine",
          "items": [
            "morellonomicon"
          ]
        },
        {
          "champ": "nasus",
          "items": [
            "crownguard",
            "spirit-visage",
            "gargoyle-stoneplate"
          ]
        },
        {
          "champ": "lillia",
          "items": []
        },
        {
          "champ": "kennen",
          "items": []
        },
        {
          "champ": "leona",
          "items": []
        },
        {
          "champ": "k-sante",
          "items": []
        },
        {
          "champ": "vi",
          "items": []
        }
      ],
      "levels": {},
      "levelTiming": {
        "2": "1.3",
        "3": "1.4",
        "4": "2.3",
        "5": "3.1",
        "6": "3.2",
        "7": "5.1"
      },
      "rollRounds": [
        "3.2",
        "3.3",
        "3.4",
        "4.1"
      ],
      "unitStats": {
        "jax": {
          "top": [
            {
              "item": "titans-resolve"
            },
            {
              "item": "bloodthirster"
            },
            {
              "item": "spear-of-shojin"
            }
          ]
        },
        "nasus": {
          "top": [
            {
              "item": "crownguard"
            },
            {
              "item": "spirit-visage"
            },
            {
              "item": "gargoyle-stoneplate"
            }
          ]
        },
        "seraphine": {
          "top": [
            {
              "item": "morellonomicon"
            }
          ]
        }
      },
      "avgPlace": 4.4,
      "top4": 0.5138,
      "win": 0.1662,
      "pick": 0.0047,
      "pickPct": 0.47,
      "sourceCoverage": [
        "OP.GG",
        "MetaTFT"
      ],
      "statSource": "OP.GG Set 19.2b · Platinum+ · 최근 3일",
      "notes": null
    },
    {
      "id": "viego-slayer-roll7",
      "name": "Slayer Viego",
      "nameKo": "학살자 비에고",
      "tier": "A",
      "metaTier": "A",
      "style": "roll_7",
      "styleGroup": "reroll",
      "carries": [
        "viego"
      ],
      "units": [
        {
          "champ": "viego",
          "star": 2,
          "items": [
            "edge-of-night",
            "infinity-edge",
            "hand-of-justice"
          ]
        },
        {
          "champ": "amumu",
          "star": 2,
          "items": []
        },
        {
          "champ": "briar",
          "star": 2,
          "items": []
        },
        {
          "champ": "yasuo",
          "star": 2,
          "items": []
        },
        {
          "champ": "yone",
          "star": 2,
          "items": []
        },
        {
          "champ": "camille",
          "star": 2,
          "items": []
        },
        {
          "champ": "kayn",
          "star": 2,
          "items": []
        }
      ],
      "final": [
        {
          "champ": "viego",
          "items": [
            "edge-of-night",
            "infinity-edge",
            "hand-of-justice"
          ]
        },
        {
          "champ": "amumu",
          "items": []
        },
        {
          "champ": "briar",
          "items": []
        },
        {
          "champ": "yasuo",
          "items": []
        },
        {
          "champ": "yone",
          "items": []
        },
        {
          "champ": "camille",
          "items": []
        },
        {
          "champ": "kayn",
          "items": []
        }
      ],
      "levels": {},
      "levelTiming": {
        "2": "1.3",
        "3": "1.4",
        "4": "2.1",
        "5": "2.5",
        "6": "3.2",
        "7": "4.1",
        "8": "5.2"
      },
      "rollRounds": [
        "3.2",
        "3.3",
        "3.4",
        "4.1"
      ],
      "unitStats": {
        "viego": {
          "top": [
            {
              "item": "edge-of-night"
            },
            {
              "item": "infinity-edge"
            },
            {
              "item": "hand-of-justice"
            }
          ]
        }
      },
      "avgPlace": 4.38,
      "top4": 0.5191,
      "win": 0.1118,
      "pick": 0.0013,
      "pickPct": 0.13,
      "sourceCoverage": [
        "OP.GG",
        "MetaTFT"
      ],
      "statSource": "OP.GG Set 19.2b · Platinum+ · 최근 3일",
      "notes": null
    },
    {
      "id": "jazz-jinx-fast8",
      "name": "Jazz Jinx",
      "nameKo": "재즈 징크스",
      "tier": "A",
      "metaTier": "A",
      "style": "fast_8",
      "styleGroup": "fast",
      "carries": [
        "jinx"
      ],
      "units": [
        {
          "champ": "jinx",
          "star": 2,
          "items": [
            "guinsoos-rageblade",
            "infinity-edge",
            "last-whisper"
          ]
        },
        {
          "champ": "shyvana",
          "star": 2,
          "items": [
            "gargoyle-stoneplate",
            "spirit-visage",
            "crownguard"
          ]
        },
        {
          "champ": "yuumi",
          "star": 2,
          "items": [
            "spear-of-shojin",
            "jeweled-gauntlet"
          ]
        },
        {
          "champ": "mel",
          "star": 2,
          "items": []
        },
        {
          "champ": "smeech",
          "star": 2,
          "items": []
        },
        {
          "champ": "galio",
          "star": 2,
          "items": []
        },
        {
          "champ": "braum",
          "star": 2,
          "items": []
        },
        {
          "champ": "lucian",
          "star": 2,
          "items": []
        },
        {
          "champ": "annie",
          "star": 2,
          "items": []
        }
      ],
      "final": [
        {
          "champ": "jinx",
          "items": [
            "guinsoos-rageblade",
            "infinity-edge",
            "last-whisper"
          ]
        },
        {
          "champ": "shyvana",
          "items": [
            "gargoyle-stoneplate",
            "spirit-visage",
            "crownguard"
          ]
        },
        {
          "champ": "yuumi",
          "items": [
            "spear-of-shojin",
            "jeweled-gauntlet"
          ]
        },
        {
          "champ": "mel",
          "items": []
        },
        {
          "champ": "smeech",
          "items": []
        },
        {
          "champ": "galio",
          "items": []
        },
        {
          "champ": "braum",
          "items": []
        },
        {
          "champ": "lucian",
          "items": []
        },
        {
          "champ": "annie",
          "items": []
        }
      ],
      "levels": {},
      "levelTiming": {
        "2": "1.3",
        "3": "1.4",
        "4": "2.1",
        "5": "2.5",
        "6": "3.2",
        "7": "4.1",
        "8": "4.2"
      },
      "rollRounds": [
        "4.2",
        "5.1"
      ],
      "unitStats": {
        "jinx": {
          "top": [
            {
              "item": "guinsoos-rageblade"
            },
            {
              "item": "infinity-edge"
            },
            {
              "item": "last-whisper"
            }
          ]
        },
        "shyvana": {
          "top": [
            {
              "item": "gargoyle-stoneplate"
            },
            {
              "item": "spirit-visage"
            },
            {
              "item": "crownguard"
            }
          ]
        },
        "yuumi": {
          "top": [
            {
              "item": "spear-of-shojin"
            },
            {
              "item": "jeweled-gauntlet"
            }
          ]
        }
      },
      "avgPlace": 4.35,
      "top4": 0.5346,
      "win": 0.1038,
      "pick": 0.0024,
      "pickPct": 0.24,
      "sourceCoverage": [
        "OP.GG",
        "MetaTFT"
      ],
      "statSource": "OP.GG Set 19.2b · Platinum+ · 최근 3일",
      "notes": null
    },
    {
      "id": "vayne-juggernaut-fast8",
      "name": "Juggernaut Vayne",
      "nameKo": "저그너트 베인",
      "tier": "S",
      "metaTier": "S",
      "style": "fast_8",
      "styleGroup": "fast",
      "carries": [
        "vayne"
      ],
      "units": [
        {
          "champ": "vayne",
          "star": 2,
          "items": [
            "guinsoos-rageblade",
            "last-whisper",
            "giant-slayer"
          ]
        },
        {
          "champ": "graves",
          "star": 2,
          "items": []
        },
        {
          "champ": "zac",
          "star": 2,
          "items": [
            "gargoyle-stoneplate",
            "spirit-visage",
            "crownguard"
          ]
        },
        {
          "champ": "yorick",
          "star": 2,
          "items": []
        },
        {
          "champ": "pyke",
          "star": 2,
          "items": []
        },
        {
          "champ": "twisted-fate",
          "star": 2,
          "items": []
        },
        {
          "champ": "gnar",
          "star": 2,
          "items": []
        },
        {
          "champ": "olaf",
          "star": 2,
          "items": []
        },
        {
          "champ": "taric",
          "star": 2,
          "items": []
        }
      ],
      "final": [
        {
          "champ": "vayne",
          "items": [
            "guinsoos-rageblade",
            "last-whisper",
            "giant-slayer"
          ]
        },
        {
          "champ": "graves",
          "items": []
        },
        {
          "champ": "zac",
          "items": [
            "gargoyle-stoneplate",
            "spirit-visage",
            "crownguard"
          ]
        },
        {
          "champ": "yorick",
          "items": []
        },
        {
          "champ": "pyke",
          "items": []
        },
        {
          "champ": "twisted-fate",
          "items": []
        },
        {
          "champ": "gnar",
          "items": []
        },
        {
          "champ": "olaf",
          "items": []
        },
        {
          "champ": "taric",
          "items": []
        }
      ],
      "levels": {},
      "levelTiming": {
        "2": "1.3",
        "3": "1.4",
        "4": "2.1",
        "5": "2.5",
        "6": "3.2",
        "7": "4.1",
        "8": "4.2"
      },
      "rollRounds": [
        "4.2",
        "5.1"
      ],
      "unitStats": {
        "vayne": {
          "top": [
            {
              "item": "guinsoos-rageblade"
            },
            {
              "item": "last-whisper"
            },
            {
              "item": "giant-slayer"
            }
          ]
        },
        "zac": {
          "top": [
            {
              "item": "gargoyle-stoneplate"
            },
            {
              "item": "spirit-visage"
            },
            {
              "item": "crownguard"
            }
          ]
        }
      },
      "avgPlace": 4.41,
      "top4": 0.5306,
      "win": 0.0963,
      "pick": 0.0054,
      "pickPct": 0.54,
      "sourceCoverage": [
        "OP.GG",
        "MetaTFT",
        "LoLCHESS.GG"
      ],
      "statSource": "OP.GG Set 19.2b · Platinum+ · 최근 3일",
      "notes": null
    },
    {
      "id": "ahri-bodyguard-fast8",
      "name": "Bodyguard Ahri",
      "nameKo": "경호대 아리",
      "tier": "A",
      "metaTier": "A",
      "style": "fast_8",
      "styleGroup": "fast",
      "carries": [
        "ahri",
        "yuumi"
      ],
      "units": [
        {
          "champ": "ahri",
          "star": 2,
          "items": [
            "spear-of-shojin",
            "jeweled-gauntlet",
            "nashors-tooth"
          ]
        },
        {
          "champ": "yuumi",
          "star": 2,
          "items": [
            "void-staff",
            "morellonomicon"
          ]
        },
        {
          "champ": "garen",
          "star": 2,
          "items": [
            "steraks-gage",
            "gargoyle-stoneplate",
            "spirit-visage"
          ]
        },
        {
          "champ": "leona",
          "star": 2,
          "items": []
        },
        {
          "champ": "galio",
          "star": 2,
          "items": []
        },
        {
          "champ": "k-sante",
          "star": 2,
          "items": []
        },
        {
          "champ": "lucian",
          "star": 2,
          "items": []
        },
        {
          "champ": "illaoi",
          "star": 2,
          "items": []
        },
        {
          "champ": "smeech",
          "star": 2,
          "items": []
        }
      ],
      "final": [
        {
          "champ": "ahri",
          "items": [
            "spear-of-shojin",
            "jeweled-gauntlet",
            "nashors-tooth"
          ]
        },
        {
          "champ": "yuumi",
          "items": [
            "void-staff",
            "morellonomicon"
          ]
        },
        {
          "champ": "garen",
          "items": [
            "steraks-gage",
            "gargoyle-stoneplate",
            "spirit-visage"
          ]
        },
        {
          "champ": "leona",
          "items": []
        },
        {
          "champ": "galio",
          "items": []
        },
        {
          "champ": "k-sante",
          "items": []
        },
        {
          "champ": "lucian",
          "items": []
        },
        {
          "champ": "illaoi",
          "items": []
        },
        {
          "champ": "smeech",
          "items": []
        }
      ],
      "levels": {},
      "levelTiming": {
        "2": "1.3",
        "3": "1.4",
        "4": "2.1",
        "5": "2.5",
        "6": "3.2",
        "7": "4.1",
        "8": "4.2"
      },
      "rollRounds": [
        "4.2",
        "5.1"
      ],
      "unitStats": {
        "ahri": {
          "top": [
            {
              "item": "spear-of-shojin"
            },
            {
              "item": "jeweled-gauntlet"
            },
            {
              "item": "nashors-tooth"
            }
          ]
        },
        "garen": {
          "top": [
            {
              "item": "steraks-gage"
            },
            {
              "item": "gargoyle-stoneplate"
            },
            {
              "item": "spirit-visage"
            }
          ]
        },
        "yuumi": {
          "top": [
            {
              "item": "void-staff"
            },
            {
              "item": "morellonomicon"
            }
          ]
        }
      },
      "avgPlace": 4.42,
      "top4": 0.5106,
      "win": 0.1476,
      "pick": 0.0052,
      "pickPct": 0.52,
      "sourceCoverage": [
        "OP.GG",
        "MetaTFT"
      ],
      "statSource": "OP.GG Set 19.2b · Platinum+ · 최근 3일",
      "notes": null
    },
    {
      "id": "jinx-ionic-fast8",
      "name": "Ionic Spark Jinx",
      "nameKo": "이온 충격기 징크스",
      "tier": "A",
      "metaTier": "A",
      "style": "fast_8",
      "styleGroup": "fast",
      "carries": [
        "jinx",
        "aurora"
      ],
      "units": [
        {
          "champ": "jinx",
          "star": 2,
          "items": [
            "guinsoos-rageblade",
            "infinity-edge",
            "krakens-fury"
          ]
        },
        {
          "champ": "shyvana",
          "star": 2,
          "items": [
            "gargoyle-stoneplate",
            "spirit-visage",
            "crownguard"
          ]
        },
        {
          "champ": "gwen",
          "star": 2,
          "items": []
        },
        {
          "champ": "aurora",
          "star": 2,
          "items": [
            "nashors-tooth",
            "strikers-flail",
            "jeweled-gauntlet"
          ]
        },
        {
          "champ": "miss-fortune",
          "star": 2,
          "items": []
        },
        {
          "champ": "annie",
          "star": 2,
          "items": []
        },
        {
          "champ": "elise",
          "star": 2,
          "items": []
        },
        {
          "champ": "leona",
          "star": 2,
          "items": []
        },
        {
          "champ": "galio",
          "star": 2,
          "items": []
        }
      ],
      "final": [
        {
          "champ": "jinx",
          "items": [
            "guinsoos-rageblade",
            "infinity-edge",
            "krakens-fury"
          ]
        },
        {
          "champ": "shyvana",
          "items": [
            "gargoyle-stoneplate",
            "spirit-visage",
            "crownguard"
          ]
        },
        {
          "champ": "gwen",
          "items": []
        },
        {
          "champ": "aurora",
          "items": [
            "nashors-tooth",
            "strikers-flail",
            "jeweled-gauntlet"
          ]
        },
        {
          "champ": "miss-fortune",
          "items": []
        },
        {
          "champ": "annie",
          "items": []
        },
        {
          "champ": "elise",
          "items": []
        },
        {
          "champ": "leona",
          "items": []
        },
        {
          "champ": "galio",
          "items": []
        }
      ],
      "levels": {},
      "levelTiming": {
        "2": "1.3",
        "3": "1.4",
        "4": "2.1",
        "5": "2.5",
        "6": "3.2",
        "7": "4.1",
        "8": "4.2"
      },
      "rollRounds": [
        "4.2",
        "5.1"
      ],
      "unitStats": {
        "jinx": {
          "top": [
            {
              "item": "guinsoos-rageblade"
            },
            {
              "item": "infinity-edge"
            },
            {
              "item": "krakens-fury"
            }
          ]
        },
        "shyvana": {
          "top": [
            {
              "item": "gargoyle-stoneplate"
            },
            {
              "item": "spirit-visage"
            },
            {
              "item": "crownguard"
            }
          ]
        },
        "aurora": {
          "top": [
            {
              "item": "nashors-tooth"
            },
            {
              "item": "strikers-flail"
            },
            {
              "item": "jeweled-gauntlet"
            }
          ]
        }
      },
      "avgPlace": 4.44,
      "top4": 0.4995,
      "win": 0.1283,
      "pick": 0.0039,
      "pickPct": 0.39,
      "sourceCoverage": [
        "OP.GG",
        "MetaTFT"
      ],
      "statSource": "OP.GG Set 19.2b · Platinum+ · 최근 3일",
      "notes": null
    },
    {
      "id": "xayah-gufeng-fast9",
      "name": "Gu Feng Xayah",
      "nameKo": "고풍 자야",
      "tier": "A",
      "metaTier": "A",
      "style": "fast_9",
      "styleGroup": "fast",
      "carries": [
        "xayah"
      ],
      "units": [
        {
          "champ": "xayah",
          "star": 2,
          "items": [
            "last-whisper",
            "spear-of-shojin",
            "infinity-edge"
          ]
        },
        {
          "champ": "wukong",
          "star": 2,
          "items": [
            "gargoyle-stoneplate",
            "spirit-visage",
            "crownguard"
          ]
        },
        {
          "champ": "janna",
          "star": 2,
          "items": []
        },
        {
          "champ": "lee-sin",
          "star": 2,
          "items": []
        },
        {
          "champ": "dr-mundo",
          "star": 2,
          "items": []
        },
        {
          "champ": "miss-fortune",
          "star": 2,
          "items": []
        },
        {
          "champ": "leona",
          "star": 2,
          "items": []
        },
        {
          "champ": "alune",
          "star": 2,
          "items": []
        },
        {
          "champ": "k-sante",
          "star": 2,
          "items": []
        }
      ],
      "final": [
        {
          "champ": "xayah",
          "items": [
            "last-whisper",
            "spear-of-shojin",
            "infinity-edge"
          ]
        },
        {
          "champ": "wukong",
          "items": [
            "gargoyle-stoneplate",
            "spirit-visage",
            "crownguard"
          ]
        },
        {
          "champ": "janna",
          "items": []
        },
        {
          "champ": "lee-sin",
          "items": []
        },
        {
          "champ": "dr-mundo",
          "items": []
        },
        {
          "champ": "miss-fortune",
          "items": []
        },
        {
          "champ": "leona",
          "items": []
        },
        {
          "champ": "alune",
          "items": []
        },
        {
          "champ": "k-sante",
          "items": []
        }
      ],
      "levels": {},
      "levelTiming": {
        "2": "1.3",
        "3": "1.4",
        "4": "2.1",
        "5": "2.5",
        "6": "3.2",
        "7": "4.1",
        "8": "4.2",
        "9": "5.2"
      },
      "rollRounds": [
        "4.2",
        "5.1"
      ],
      "unitStats": {
        "xayah": {
          "top": [
            {
              "item": "last-whisper"
            },
            {
              "item": "spear-of-shojin"
            },
            {
              "item": "infinity-edge"
            }
          ]
        },
        "wukong": {
          "top": [
            {
              "item": "gargoyle-stoneplate"
            },
            {
              "item": "spirit-visage"
            },
            {
              "item": "crownguard"
            }
          ]
        }
      },
      "avgPlace": 4.68,
      "top4": 0.4525,
      "win": 0.1451,
      "pick": 0.0025,
      "pickPct": 0.25,
      "sourceCoverage": [
        "OP.GG",
        "MetaTFT"
      ],
      "statSource": "OP.GG Set 19.2b · Platinum+ · 최근 3일",
      "notes": "MetaTFT Pro 평가는 A이나 OP.GG 최근 표본의 평균 등수·TOP4는 상대적으로 낮아, 상황이 맞을 때만 선택하도록 낮은 평가 점수를 적용."
    }
  ]
};
