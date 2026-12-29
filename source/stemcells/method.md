# Stem cell to tissue layer: method and status (26 Dec 2026)

Status: published 26 Dec 2026 as part of DNA Explorer 3D (see the project notes for the version).

## What it shows
One ladder per gene: promoter methylation beside RNA, for 14 cell states plus 7 mature blood cells (RNA only). A reading in words on top. Clicking a row colours the DNA beads by that state.

## Data (all GEO, all public group averages)
| Block | Methylation | RNA |
|---|---|---|
| ES 19 / iPS 29 samples; nerve precursors 9 | GSE31848, 450K | GSE30652, HT-12 v3 array: ES 107, iPS 52, no nerve precursors |
| Mesenchymal 4, neural 2 stem cell lines | GSE30653, 27K array, aligned to 450K | GSE30652 |
| HSC, MPP, LMPP, CMP, GMP, MEP | GSE63409, 5 healthy donors | GSE74246 RNA-seq, 3-4 donors each |
| 7 mature or later blood cells | none | GSE74246 |
| Fetal tissue, adult tissue, cells from tissue | GSE31848: 37, 23, 22 | GSE30652: 12, 20, 31 |

Papers: Nazor 2012 Cell Stem Cell (10.1016/j.stem.2012.02.013); Jung 2015 Nature Communications (10.1038/ncomms9489); Corces 2016 Nature Genetics (10.1038/ng.3646).

## Corrections made on 26 Dec
- The "cells made from ES/iPS" group had matched "undifferentiated" and so included 6 parthenogenetic stem cell lines. Now only the 9 neural and oligodendrocyte precursors (days 22-42). POU5F1 there is 74%, not 61%; NANOG 49%, not 40%.
- The blood methylation study is in Nature Communications, not Cell Reports.
- Tissue is 10 fetal and 13 adult organs, not "14 kinds".
- The expression companion is the same study and laboratory, but not the same samples: 1 sample ID in common.

## Processing
- Array: authors' RSN-normalised signal, log2, one probe per gene (highest mean); detected = p < 0.01 (authors' threshold) in at least half the samples; "some" = 8-50%.
- RNA-seq: raw counts, TPM with 2013 RefSeq transcript lengths, median-of-ratios scaling over 49 healthy samples; detected = TPM >= 1 and >= 5 reads in at least half the donors.
- Rank = share of 15,518 protein-coding genes (measured on both platforms) with less RNA in that cell. Used because array and RNA-seq units cannot be compared.
- 27K rows: per-CpG offset from five cell types measured on both arrays. Held-out error 5.0 points before, 1.6-2.0 after. Shown for a gene only where its few CpGs match the full promoter average within 12 points in all other states.
- Headlines about blood appear only if the change is >= 4-fold, no donor overlaps, and it is also the largest change; "on" needs rank >= 75.

## Checks
- 399,430 RNA values and 124,488 methylation values decoded in the browser against the source matrices: 0 wrong.
- Markers right: POU5F1, NANOG, LIN28A only in ES/iPS; NT5E, THY1, ENG on and PTPRC, CD34 off in mesenchymal; SOX2, NES, GFAP in neural; HLF in HSC; KLF1, GATA1 in MEP and erythroid; CD14, CD19, CD3E, CD8A in their cells.
- HSC, 17,378 protein-coding genes: on in 78.1% with promoter < 25% methylated, 52.0% at 25-60%, 14.5% above 60%.
- GMP vs MEP: 66 genes change promoter methylation by > 15 points and RNA by > 2-fold; 58 in opposite directions.

## Known limits
Low-abundance RNA is missed by the array (TERT reads off in ES cells). Dead probes read off (PAX6). RNA-seq is unstranded. Sorted MEP carries some white-cell RNA (MPO, ELANE). No methylation on X, Y or MT. Mesenchymal and cultured fibroblasts look alike. No gut, skin or muscle stem cells: nothing comparable found.
