# Statistics coverage

This inventory starts with the 49 sections dispatched by `loadStatisticsUpdate` in the pinned game revision. These are sections, not a count of individual statistics: some contain several formulas. Add gameplay formulas that are not in this menu as they are found (e.g. reset gates and automation reads).

## Workflow

1. Pick a section and identify the actual runtime calculation. Use its Stats for Nerds listing as a checklist, not the authority: check any separate unrolled formula and wrapper.
2. Trace direct inputs back to their effects or stored values. Keep flat terms, multipliers, caps, exponents, and gates distinct where they change the relationship. Use stable IDs so an upgrade shared across statistics gets one node.
3. Follow the output forward to real consumers. Distinguish a projected value, an actual payout, and a condition that merely reads it.
4. Audit source definitions by category after each related batch. Search upgrade and achievement effect keys for consumers missed by the statistic pass. Do not publish description-only edges or infer an effect from a name.
5. Mark coverage only after checking the formula, the conditions on its direct inputs, and the main gameplay consumers at the pinned revision. Keep partial items visible. Use scripts to enumerate and cross-reference; verify indirect dependencies and branches against source before adding them.

**Coverage:** Every section has a graph entry. “Core formula/product mapped” denotes curated relationships. “Source mapped” denotes direct code reads and calls from the selected pinned formulas, not a manually verified map of every transitive input, branch, or gameplay consumer.

## Ascension and cube economy

| Section | Coverage |
|---|---|
| [`ascensionSpeedMultiplierStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6587) | Core formula mapped; downstream selective |
| [`ascensionCountMultiplierStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6590) | Core formula mapped; achievement internals selective |
| [`freeCorruptionLevelStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6593) | Core formula mapped; both effective level consumers mapped |
| [`cubeBankStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6596) | Core formula mapped; deeper source formulas selective |
| [`globalCubeMultiplierStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6622) | Core product mapped; upstream subformulas selective |
| [`cubeMultiplierStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6625) | Core product mapped; research subtotal grouped |
| [`tesseractMultiplierStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6628) | Core product mapped |
| [`hypercubeMultiplierStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6631) | Core product mapped |
| [`platonicMultiplierStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6634) | Core product mapped |
| [`hepteractMultiplierStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6637) | Core product mapped |
| [`octeractMultiplierStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6640) | Core product mapped; income gate and Tau mapped |

## Time, production, and ant economy

| Section | Coverage |
|---|---|
| [`globalSpeedIgnoreDRStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6559) | Core product mapped |
| [`globalSpeedMultiplierStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6562) | Core formula mapped; downstream selective |
| [`constructionStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6541) | Core formula mapped; type-specific cost consumers mapped |
| [`freeAccelMultStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6544) | Core formulas mapped; grouped research and upgrade pools |
| [`antSpeedMultStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6565) | Core formula mapped; production gate and challenge exponents mapped |
| [`antSacrificeMultStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6568) | Core formula mapped; separate reward and Immortal ELO paths |
| [`eloStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6571) | Core base and effective ELO formulas mapped |
| [`additiveAntELOMultStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6575) | Core formula mapped; minimum multiplier recorded |
| [`rebornELOCreationSpeedMultStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6578) | Core formula mapped; activation cap, stage feedback, and Lotus mapped |
| [`taxStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6670) | Source mapped; direct formula references |
| [`coinStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6673) | Source mapped; direct formula references |

## Offerings, obtainium, and runes

| Section | Coverage |
|---|---|
| [`baseOfferingStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6528) | Source mapped; direct formula references |
| [`offeringMultiplierStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6531) | Source mapped; direct formula references |
| [`runeEffectMultiplierStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6534) | Source mapped; direct formula references |
| [`salvageStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6538) | Source mapped; direct formula references |
| [`baseObtainiumStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6547) | Source mapped; direct formula references |
| [`obtainiumIgnoreDRStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6550) | Source mapped; direct formula references |
| [`obtainiumMultiplierStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6553) | Source mapped; direct formula references |
| [`talismanRuneBonusMultiplierStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6581) | Source mapped; direct formula references |

## Quarks and other rewards

| Section | Coverage |
|---|---|
| [`globalQuarkMultiplierStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6556) | Source mapped; direct formula references |
| [`powderMultiplierStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6584) | Source mapped; direct formula references |
| [`goldenQuarkMultiplierStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6599) | Source mapped; direct formula references |
| [`goldenQuarkPurchaseCostStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6602) | Source mapped; direct formula references |
| [`addCodeStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6605) | Source mapped; direct formula references |
| [`shopVoucherStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6667) | Source mapped; direct formula references |

## Ambrosia and the Purple Reactor

| Section | Coverage |
|---|---|
| [`ambrosiaAdditiveLuckMultStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6610) | Source mapped; direct formula references |
| [`ambrosiaLuckStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6613) | Source mapped; direct formula references |
| [`ambrosiaBlueberryStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6616) | Source mapped; direct formula references |
| [`ambrosiaGenerationStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6619) | Source mapped; direct formula references |
| [`luckConversionStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6643) | Source mapped; direct formula references |
| [`redAmbrosiaLuckStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6646) | Source mapped; direct formula references |
| [`redAmbrosiaGenerationStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6649) | Source mapped; direct formula references |
| [`purpleHoneyEfficiencyStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6652) | Source mapped; direct formula references |
| [`purpleHalfLifeStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6655) | Source mapped; direct formula references |
| [`purpleReactantCapacityStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6658) | Source mapped; direct formula references |
| [`purpleHoneyLuckStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6661) | Source mapped; direct formula references |
| [`purpleHoneyProgressRequirementStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6664) | Source mapped; direct formula references |

## Miscellaneous

| Section | Coverage |
|---|---|
| [`miscStats`](https://github.com/Pseudo-Corp/SynergismOfficial/blob/49f3b72af1da393ef420289d0dbba29f30185a5d/src/Statistics.ts#L6525) | Source mapped; direct formula references |
