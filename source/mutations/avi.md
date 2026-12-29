# AlphaGenome Variant Impact (AVI) scores for the single-letter ClinVar mutations

What: one predicted-impact score per single-letter change, PHRED scale (10 = top 10% of all ~9 billion possible
single-letter changes in hg38, 20 = top 1%, 30 = top 0.1%). Made by Google DeepMind: Cheng et al., AlphaGenome Atlas,
medRxiv 2026, doi 10.64898/2026.09.16.26363192; model: Avsec et al., Nature 2026.

How they were looked up (26 December 2026):
1. `clinvar_snvs.vcf.gz`: every single-letter mutation of ../annotate.py's output (181,610 distinct ones).
2. www.ensembl.org → Ensembl VEP, human GRCh38, GENCODE 50, option "AVI" only.
3. `read_vep.js.txt`, run in the results tab: reads the job's VCF download and keeps chromosome, position, ref, alt and AVI_PHRED.
4. `read_avi.py` → avi.pkl, used by ../pack.py.

Second look-up (29 December 2026): the 94 mutations added to the page on 27 December had no score. They were looked up the same way,
together with 20 mutations that already had one. All 20 came back the same (largest difference 0.013, from rounding), and all 94 were written
into data/mut by `add_avi.mjs` (in tests.bin). Single-letter mutations still without a score: the 113 mitochondrial ones.

Terms (read 26 December 2026; AlphaGenome Services Additional Terms of Service, last modified 6 November 2026): the plain AVI scores are
"Permissive Use Downloadable Artifacts for Commercial and Non-Commercial Use"; output may be shared. The feature breakdown, splicing scores
and API values are for non-commercial use only and are NOT used here. The Atlas website, linked from each mutation, is for non-commercial use.
Predictions are for research only and must not be used for clinical decisions.
