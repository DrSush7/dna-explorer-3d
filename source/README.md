# DNA Explorer 3D (Gene Strand Explorer) — source

Not loaded by the page; kept here so the project can be rebuilt or extended later. Python, C and shell scripts and the page template are stored with a .txt suffix — drop it before running.

## Start here in a new workspace
Working copy: `src/` (the .js files, index.html), `gencode/`, `mut/` (= `mutations/`), `stemcells/`, `fold/`, `dist/` (the site), `build/`. `package.json` + `npm i`, `index.html.txt` → src/index.html, then
`npx esbuild main.js --bundle --minify --format=iife --outfile=../dist/app.js`. `tests.bin` is a gzipped tar of the browser tests (Playwright, paths under /home/claude/gse; `test/lib.py` opens the page on
port 8765, `test/build.sh` builds). Copy the site's own data files into dist/ first. **`gencode/make.sh` is the whole data build in order, about 20 minutes;** `make.sh names` reruns only what depends on names and cards.
A gene is known by its place in genes.json in almost every data file: after any change to the list, rebuild all of them and publish them together.

**Speed (2 Jan 2027).** Start: `start.json` is genes.json in columns (`start.py`, checked row by row by `start_check.mjs`; rebuild it after any change to genes.json — page.py does); index.html paints the loading screen first, asks for the script and the start files at once, and the opening zoom (`intro.js`)
runs while they load. Shaders are compiled ahead (`warm`, `warmNext` in main.js). Drawing: `glow.js` replaces three's composer, bloom and output passes by one picture pass, the blur steps on a small copy, and one last pass; no multisampling on a canvas that only ever gets a full-screen quad; far strand parts have simpler beads and rungs (`LOD`);
the DNA borders of the panels are laid from ready-made tiles (`strandfold.js`). `quality.js` watches the time between frames and gives up panel blur, then sharpness, but only keeps a step that helps. Files: a gene's are asked for while the pointer rests on it (`ahead`); every data address carries a short version (`net.js`, `DATA_VER` in index.html, written by page.py), so browsers keep them.
The three fonts are in fonts/ (SIL Open Font License). Measured on a laptop with Intel UHD 620 graphics, 1150 × 865 points, work per frame before and after: chromosome 8.3 → 7.2 ms, strand 14.8 → 6.7, gene 12.2 → 6.6, piece 7.9 → 5.0. Test: `test/t_speed.py`.

**How good the predicted bends are (2 Jan 2027).** `bend_test.py`: the angle table equals both papers; against 94,876 measured DNA pieces (Basu et al. 2020) the direction of a bend of 25° or more is within 45° of the measured one in 69% (random) and 63% (yeast) of pieces, 25% by chance; how readily a piece loops is hardly predicted (r = 0.10 and 0.11);
in MYC only 4 of the 12 stretches mapped in gels (Ohki et al. 1998) hold a predicted bend, 2.8 by chance. The page says so where it explains the bends (`BEND_TRUST`).

**Bends and pins (27 Dec 2026).** `vee.js`: a bend is a pink V that faces the viewer and is opened to exactly its angle (levels 4, 5, 6); gold is left to CpG islands. Since 28 Dec 2026 the Vs hang from the lines (level 4: the straight line of the gene's parts, class `LineVees`, each V straight over its bend; levels 5 and 6: the overview line), never from the helix; pointing at a V rings its bend. Angles are shown in whole degrees, rounded from half degrees as stored in ab/. `beads.js`: with the ageing layer on, a pin's height is the change since the
youngest age of that study, on a scale set per gene and tissue (`spanOf` in ageing.js: the largest change, rounded up to 2, 3, 5, 10, 15, 20, 30, 40, 50, 60, 80 or 100 points), with a ruler beside the DNA; CpGs without a clear change stay small and grey. A switch
brings back 0–100%. **Atoms (28 Dec 2026, level 8).** `atoms.js`: the chosen base pair stands in the middle, bonded along both strands to the pairs before and after it; scrolling slides along the gene. It opens from a letter in an exon or intron (level 6), and in the promoter,
UTRs and termination region (level 5), and walks on over every border: `atomPiece()` in main.js, −1 = promoter, 0 … = exons and introns, last = termination region. In coding exons the amino acids run beside their codons as one joined chain, at the same scale. Nothing is loaded for the shapes: all
coordinates are part of the code. **Pairs:** the B-DNA fibre model of Chandrasekaran & Arnott, J Biomol Struct Dyn 1996;13:1015, Table I (36°, 3.375 Å a step), as shipped with open-source PyMOL, whose code credits 3DNA for its nucleotides (Lu & Olson, Nucleic Acids Res 2003;31:5108). Checked on 29 Dec 2026: all 49 atoms equal the table to 0.001 Å with every sign reversed; read literally, the printed table is the mirror image of DNA, ours has the natural hand. Until 28 Dec 2026 this said Arnott & Hukins 1972. Read against that paper's Table 5, the bases agree within 0.004–0.013 Å but the sugars and phosphates do not (whole nucleotides 0.55–0.58 Å r.m.s., phosphorus at 8.91 Å from the axis there, 9.22 Å here), so it is not the source (`atoms/frag.py`, `atoms/table.py` in tests.bin). **Unwound form** (`atoms/ladder.py`, reruns to the same numbers): to show pairs side by side the
twist is taken out and the pairs are moved 2.6 Å down and 5.9 Å forward; only sugars and phosphates move, with bond lengths, angles, sugar shape and handedness held. 21 steps lead from the helix (button "Twist into a helix") to this form. `test/t_ladder.mjs`: bonds within 0.011 Å of the helix (0.06 Å during the turn), joints 1.600–1.603 Å, no
handedness changed, closest unbonded neighbours 2.65 Å; phosphate to phosphate 6.45 Å (6.63 Å in the helix), so the strands uncoil but are not stretched. **Chain:** phi −75°, psi 146°, three amino acids to a turn, 3.08 Å each; ideal backbone, side chains from PyMOL's fragments in common rotamers (Lovell et al. 2000); all
400 neighbour pairs checked for contacts. **Crystals:** `test/t_atoms.mjs` compares each pair with 1BNA (0.45–0.66 Å r.m.s.) and 355D (0.48–0.72 Å; pdb files from RCSB). **Letters:** `test/k10.py`: 250 random pairs agree with the exon view in letter, partner, place and amino acid, and 500 steps over borders move by exactly one base.
**Methylation at the atoms:** `atomMethAt()` reads am/{c}.json for the chosen tissue and age, or the chosen cell with the stem cell layer; where that has no value (about 14 of 15 CpGs) the Human Methylation Atlas fills in, marked "seq." with a dashed edge (step 6b). Solid methyl group from 50% of DNA copies, see-through below, grey "?" where neither has a value. The predicted bends and hydrogen atoms are not drawn.
Vs and pins are checked in `test/i3.py`: angles on the screen equal the data, pin heights equal the fitted change.

## Which genes (27 Dec 2026)
GENCODE v50 (Ensembl 116, GRCh38.p14), the full annotation: the basic one lacks the canonical tag for about 6,000 genes. **58,487 genes** = 20,107 protein-coding, 34,866 lncRNA, 1,878 microRNA, 1,183 other small RNA,
412 antibody and T-cell receptor segments, 41 regulatory pseudogenes. Rules, in `gencode/build_genes.py`:
- In: protein-coding, lncRNA (all, named or not), microRNA, IG/TR gene segments, mitochondrial rRNA and tRNA, snoRNA, scaRNA, rRNA, sRNA, vault RNA, ribozyme. snRNA and misc_RNA only if they have an HGNC symbol that NCBI does
  not call a pseudogene. That last condition matters: HGNC also names repeat copies (RNU6-12P). All 35,131 genes of the earlier list (the lab's expression panel, flag 1) are among them.
- Out: other pseudogenes, TEC (to be experimentally confirmed), artifacts, repeat copies of small RNA genes.
- Regulatory pseudogenes (`gencode/regulatory_pseudogenes.csv`, 41 with the PubMed ID of the study): found by searching the titles of NCBI GeneRIFs of pseudogenes for regulatory wording, then reading them. 144 matched; 100 of these were
  already in through a lncRNA record at the same place (PTENP1 …). A study that reports a job is not proof of one: the card says "a published study reports".
  Since 29 Dec 2026 `pseudonotes.js` holds one sentence and the PubMed ID for 74 more, shown on the cards of the RNA genes made from them. Of the pseudogenes behind 206 RNA genes, 198 have studies in GeneRIF; for 28 these are only association scans; the other 170 were read. A sentence was written where a study reports what the RNA does.
  All 74 studies exist in PubMed under the stated title. 72 of them have a DOI and none is marked as retracted in Crossref, except that two could not be checked there (30840269, 32964971); 25701119 has a published correction that was not read. One study each, mostly in cancer cell lines.
- Names: today's official symbol (NCBI gene_info, HGNC). If two records share one, it goes to the MANE gene, then the one NCBI points to, then the lab gene; the others go by their Ensembl ID (181, of them 157 lab genes, mostly
  snoRNA copies). The 28 genes of the pseudoautosomal regions drawn on Y are NAME_PAR_Y. 29,892 genes have no official name (flag 2).
- genes.json row: name, Ensembl ID, chromosome (0–24 = 1…22, X, Y, MT), start, end, strand, group, biotype, full name, hallmark/clock bits, curated, clock signs, other name or 0 (the lab's name, or an earlier symbol: search, links and
  patient tables find it), flags: 1 lab panel · 2 no official name · 4 the reference genome carries a version that can't make the full protein (50 genes; GENCODE transcript type protein_coding_LoF) · 8 a name shared by copies: a table
  row with only that name is reported as ambiguous and not coloured (42).
- Tested: all 35,131 earlier genes are in at the same positions; 34,953 are still found by their earlier name, 176 share a name and are ambiguous (as before), and CAST and FAM174C now mean the MANE gene, a new Ensembl record.
- 1,572 lncRNAs share exon bases with a named pseudogene on the same strand, and their card says so: 659 with at least half of their RNA ("transcribed from"), 913 with less ("part of it is", marked ~ in cards/).

## Build
1. `gencode/build_genes.py` — genes, names and exons of the Ensembl canonical transcript, from GENCODE's own GTF: struct/*.json. All 34,538 structures of the version before are identical; the 593 coding genes and IG/TR segments that had none now have one.
   Against MANE Select 1.5 (`check_mane`): 19,299 of 19,299 genes with the same exons, 19,229 of 19,229 with the same coding range and the same protein, read by the app's own code. (64 MANE genes lie on patches or alternate
   sequences, which are not drawn.) 46 coding genes have a stop inside the frame: 44 are the "can't make the full protein" ones, 2 are nonsense-mediated-decay models (ENSG00000281348, ENSG00000284695).
2. `gencode/cards.py` — cards/*.json, hallmark bits, curated flag. UniProt release 2026_04 (reviewed human, 20,429 entries): 19,316 coding genes matched through the canonical transcript, 176 by name, 615 without an entry. Hallmarks are
   assigned by key words in GO terms; the place in the cell of non-coding RNAs is the usual one for their kind. The card says both.
3. `gencode/flat.py` (in tests.bin) — the genome as one flat file. **Use the GenBank assembly GCA_000001405.15 (genomic.fna)**, not the "no_alt_analysis_set": that one blanks the pseudoautosomal regions of Y and centromere arrays on 5, 14, 19, 21 and 22.
   Check: 29,401,795 CpGs, the same number as the methylation atlas.
4. `gencode/letters.py` — seq/ (coding sequence), dna/ (1 kb promoter, UTRs, 1 kb termination region), intr/ (introns, and exons of genes without a coding sequence). `INTR` in
   piecedata.js holds the first gene of each of the 38 intr/ files: the script prints it.
   Whole introns (28 Dec 2026): one version of the artifact may hold 256 MB (268,435,456 bytes; a publish over that is refused), and all 2.07 billion intron bases need about 690 MB, or 517 MB at the
   tightest 2 bits a base. The page can't fetch them from another site either. So intr/ gets 66 MB and the script fills it in this order: every intron up to 600 bases; every longer one with a known disease
   mutation in its middle (537); all introns of the 65 genes with their own text and ELOVL2, of the genes with a CpG in two or more epigenetic clocks, of the 300 genes with the most known disease mutations
   (404 genes in all, RUNX1 among them); then of the protein-coding genes with the least intron in all. Result: 84,069 of 255,853 introns whole; all introns whole in 10,412 of 49,843 genes with introns
   (6,626 of 18,953 protein-coding ones). The other introns hold their first 150 and last 250 bases here.
   **Since 28 Dec 2026 every intron is whole on the page:** the letters between the two ends come from the assets of step 4b a moment later. (For a few hours before, a visitor could add UCSC's chromosome file instead; that is gone.) intr/ stays because its ends show at once.
   Check: `gencode/check_intr.mjs` (all 255,853 introns and all RNA exons through the page's own code: 0 wrong letters). Run letters.py again after mutations/pack.py (make.sh does): it reads mut/ and meth/.
   Against the earlier files on chromosome 8 every letter is equal (`check_letters.py`, with all other checks in `gencode/checks.txt`; MROH5 had no exon model then). 255,834 introns: 98.74% GT–AG, 1.13% GC–AG, 0.08% AT–AC.
   Two reading rules live in anatomy.js `protein()`: 25 selenoproteins read TGA inside the frame as selenocysteine (U); 37 genes start at a codon other than ATG and still begin with M (POLGARF added). A few models start partway: a note on the page says so.
4b. **All letters of all genes, introns included** — `letters.js`, `gencode/by_place.py letters`. Every stretch from the first to the last drawn exon of a gene with an intron over 600 bases, once, by place in the genome: 1,883,555,803 letters of GRCh38 in 251 assets (628 MB, 2.5 MB each, 2 bits a letter).
   Opening an intron loads the file with its gene (two at a border, 266 genes); exons don't wait for it. If it doesn't come, the two ends are shown with "Try again". The page compares the letters with the ends it already has before it uses them.
   Checks: `test/atlas/check_letters.mjs`: the whole stretch of all 45,346 such genes, 2,163,734,244 letters read through the page's own code, equals hg38; `test/r3b.py`: 204 long introns opened in a browser on chromosomes 11, 21 and X, up to 1,240,120 bases, every tested letter, base pair and methylation value right.
5. `gencode/build_meth.py` — meth/*.json (CpG islands from the 450K and EPIC annotation), clock bits.
6. Reference methylation: `gencode/mref.py` — mref/{chr}.json = [granulocytes, T cells, hepatocytes, neurons, skeletal muscle], one character per CpG of each part, in the order `region.js analyse()` finds them. Since 27 Dec 2026 from the hg38 .beta files of
   GSE186458 (Loyfer et al. 2023), pooled per cell type (43 samples), at least 5 reads. Against the earlier files made from the bigWigs: r = 0.997–0.999 (chr 8 and 21). Coverage: 97.5% of promoter CpGs, 97.2% termination region, 97.9% 5′ UTR, 98.8% 3′ UTR.
6b. **The atlas for every CpG of the genome (28 Dec 2026, level 8)** — `atlas.js`, `gencode/by_place.py atlas`. The same pooled table as in step 6 (mref.py's cache), 5 cell types × 29,401,795 CpGs, in 227 files of about 131,000 CpGs by place in the genome, 132.6 MB in all.
   - They are **assets** of the artifact, not files of the version: up to 1 GB (1,073,741,824 bytes) and 5,000 files beside the 256 MB of a version, 32 MB each, read with `fetch('/_blob/' + id)`. Visitors who are not signed in get them too (tested 28 Dec 2026 in a private window). The page
     must declare the capability `assets`. The ids stand in `ATLAS` in atlas.js: after a new upload, match them by sha256 (list_assets against atlas_files.json, which by_place.py writes). An asset never changes; upload a new one, switch the ids, publish, then delete the old one.
   - File: JSON with `from`, `to`, `n`, `pos` (steps between CpGs, 7 bits a byte) and `lev` (5 × one byte per CpG, 0–35 = share × 35, 36 = fewer than 5 reads), each gzip as base64; the browser unpacks them itself. One file loads when a gene is opened at the atoms (0.6 MB), two if it lies across a border.
   - Plain gzip was chosen over a coder of our own: 64 MB against about 53 MB for the values, before base64, and no decoder of our own to maintain.
   - A CpG is looked up by its place in the genome, never by counting, so letters and values cannot shift against each other; a CpG that only a mutation makes has no value.
   - Rules on the page: arrays first, sequencing only where they have no value in the chosen tissue or cell, never averaged or merged; one of ten cell types, chosen on levels 4–5, on the card or beside the atoms (first choice granulocytes, muscle if the age layer shows muscle); no ages; "?" below 5 reads.
   - Coverage: of the 6,034,114 CpGs whose letters the page has, 98.2% have a value in at least one of the first five cell types and 96.5% in all five.
   - **Five more cell types (29 Dec 2026), ten in all.** Chosen to match tissues of the ageing layer: lung air sacs (alveolar epithelium, 3 samples), colon lining (left and right, 5), kidney tubules (3), prostate gland cells (4), breast gland cells (luminal, 3), of GSE186458.
     Same recipe: reads of the samples added up per CpG, then the share, at least 5 reads (94.5–95.1% of all CpGs); samples of one type agree with r 0.83–0.93. `test/atlas/atlas_more.py` pools and packs them (`mat.c` reads the .beta files), 227 parts of levels only (`J.lev`, no positions), 94 MB.
     Parts 0–124 are an asset each; the other 102 lie up to three in an asset (`bundle.py`), so `ATLAS2` in atlas.js holds `id` or `id:k`. Written by `index2.py`. Check: `check_more.mjs` reads all 294,017,950 values of the ten cell types through atlas.js: none differs from the pooled tables.
   - **The sequencing layer (29 Dec 2026, levels 4–6 and 8):** the second group of the "Methylation and age" list, "Every CpG (sequencing, no ages)". Pins, strips and the squares on the card show every CpG of the gene in the chosen cell type; where CpGs are closer than the picture can show, a pin or square is the plain average of its neighbours (said on the card).
     One layer at a time: it replaces the arrays' values, it is never mixed with them. "‹ CpG ›" beside the atoms goes to the next CpG of the gene, over the borders of exons, introns and the ends. Tests: `test/w1.py GENE W H part…`, `test/w2.py`.
   - Checks (`test/atlas/`, `test/r1b.py`, `r2b.py`): the first 147,008,975 values read back through atlas.js equal the pooled table, and all 29,401,795 positions are exactly the CG pairs of hg38; mref/ of chromosomes 11, 21, X, Y and MT, rebuilt from the packed files, equals the live files byte for byte;
     4,590 CpGs in random stretches on both strands show the right letters, place, value and source; 2,272 CpGs in 69 mutated stretches too (7 made by the change, 844 shifted by it).
7. Folded strand (fold.json, level 3) — scripts in `fold/` (since 29 Dec 2026 in tests.bin):
   - Hi-C subcompartments: Rao et al. 2014 `GSE63525_GM12878_subcompartments.bed.gz` (GEO), read in a browser tab on
     ftp.ncbi.nlm.nih.gov and run-length encoded at 100 kb (`fold/rao_chunks.py`); hg19→hg38 offsets per 100-kb bin from the
     UCSC `hg19ToHg38.over.chain.gz`, read the same way on hgdownload.soe.ucsc.edu (`fold/liftover_hg19_hg38_100kb.txt`).
     `fetch_hic_in_browser.js` has both snippets. `compart.py` builds the hg38 track and checks it against gene density.
   - `fold_sim.py 0 … 23` folds each chromosome (beads every 20 units; bonds, stiffness, a slope limit, excluded volume,
     same-subcompartment attraction / A–B repulsion, documented contacts, Xi superdomains and superloops, a flattened
     territory with the poles at the chromosome ends). `check.py` reports A/B segregation among neighbours, contact
     distances and geometry; `viewcheck.py` how often a neighbouring stretch is in camera view.
   - `export.py` resamples every 10 units (Catmull-Rom), stores int16 ×4, and runs `camside.py`, which picks per sample the side
     the level-3 camera sits on so that a neighbouring stretch is in view (≈70% of positions; the rest get an on-screen pointer).
   - `layout.py` replicates main.js `layoutAll()`; the fold is keyed to that layout, which no longer depends on the filters.
8. Curved DNA (bend.json): GRCh38 sequence of the whole stretch drawn at level 4 (1 kb promoter … 1 kb termination region,
   in transcription order) for MYC, HBB, HBE1 and IGHM, from the Ensembl REST API (`/sequence/region/human/{chr}:{a}..{b}:{strand}`,
   fetched in a browser tab; coordinates in the file). region.js `bendModel()` runs the Bolshoy et al. 1991 wedge model on it
   (roll/tilt/twist per dinucleotide step, Goodsell & Dickerson 1994 Table 1) for the level-4 kinks and the level-5 magnifier.
   Check: MYC gives 13 bends ≥ 25° over 8.7 kb, 713 bp apart on average (12 sites ~694 bp apart were mapped by gel mobility).
9. Predicted bends for the whole genome (ab/{chr}_{k}.json, one file per 32 Mb): `gencode/bends.c` (the same wedge model as `bendModel()`; ≥ 25°, local peaks over ±25 bp) → `gencode/shard.py`. 8,064,373 sites. On chr 8 all 331,656 earlier sites come out at
   the same base with the same angle; directions within 1/64 turn in 99.97%. Decoder: `bendFile()` in main.js.
   Level 4 (genescene.js) zooms along the gene. Each part goes from its schematic scale to one common scale (~360 bp across
   the view) as exp-interpolation in the zoom q (0–1). A bend is drawn once its nearest stronger bend is ≥ 2.4 units away at
   the current scale — depends on scale only, so nothing pops while panning — and at the deepest zoom every one is drawn.
   Read along the − strand the model's peaks sit one base further on, so `bendOf()` moves those sites by one (26 Dec 2026).
   - How far to trust them (26 Dec 2026, `allbend/model_check.csv`; 400 random 20-kb windows in genes, 7.96 Mb): the same steps with six other published sets of angles (Goodsell & Dickerson 1994,
     and the DNase I scale, as listed in the Python package dnacurve). Our sites fall in the other model's most curved tenth in 69–94% of cases (random places 19–20%), and the strongest tenth of
     ours (33° and more) in 88–100%. But bends of 25° or more are no more common than in random letters with the same neighbour pairs (23.6 against 24.5 per 10 kb): a predicted bend is a property
     of the sequence, not evidence of a function.
10. Histone marks (cstate/{c}.json, base64 of a binary): Roadmap Epigenomics 15-state ChromHMM, GM12878 (E116), hg38 lift
    (egg2.wustl.edu …/coreMarks/jointModel/final/E116_15_coreMarks_hg38lift_mnemonics.bed.gz), read in a browser tab:
    adjacent same-state segments merged, quiescent left out (401,750 segments). Per chromosome: varint n, then n ×
    [gap from previous end][length] varints + state byte (0 = 1_TssA … 13 = 14_ReprPCWk).
    Nucleosomes: the level-3 lens (nucleo.js) and the level-5 track beads (region.js) are drawn from textbook structure
    (147 bp, ~1.65 turns, octamer of H2A/H2B/H3/H4, H1, ~190–200 bp repeat) and, at promoters, the genome-wide average
    layout (Schones et al. 2008; Valouev et al. 2011) — not measured per gene.
11. Methylation with age (am/{c}.json, am/top.json; the "Methylation and age" layer on levels 4–6) — scripts in `ageing/`:
    - Inputs from ftp.ncbi.nlm.nih.gov/geo/series: GSE213478 (GTEx, EPIC array, 987 samples of nine tissues, ages in ten-year bands: band
      midpoints used) and GSE40279 (Hannum, 450K, 656 whole-blood samples, exact ages 19–101). Only per-CpG summaries are published here.
    - **Refitted 26 Dec 2026** with `refit.py.txt` (matrices from `to_matrix.c.txt`): every fit now also takes out the cell mix. GTEx: + autolysis score, smoking and the axes of variation
      between samples that hold at least 10% of it. Blood: + the shares of six white-cell types, estimated from sorted cells (GSE35069; Houseman et al. 2012). It rewrites characters 11–37
      of each am/ record and am/top.json. The reason and the checks are in `replication.csv`: the share of changes that go the same way in a study the app does not use was, before → now,
      blood 95 → 96% (GSE87571, 729 people), colon 91 → 95% (GSE132804, 334), breast 98 → 92% (GSE101961, 121; far fewer sites), prostate 57 → 78% (GSE76938, 51). Correlation of the
      changes per decade: 0.89 → 0.93, 0.69 → 0.87, 0.73 → 0.42, 0.05 → 0.61. 29 Dec 2026: lung 95% (GSE175458, the 202 donors without lung disease; 88,847 CpGs, r 0.88), kidney 25 of 25 CpGs (GSE79100, 31), muscle 5 of 5 (GSE50498, 48 men) and 5 of 5 (GSE171140, one sample before training of 52 people).
      Left out: GSE235414 (normal tissue beside 65 lung tumours). Its table doesn't fit its sample list: on the X chromosome all 130 samples look like women, 35 of the 65 donors are recorded as men, and ELOVL2 does not follow the recorded age (r 0.10; 0.85 in GSE175458). Ovary and testis have no second study with ages.
    - **Every measured CpG, not only those in today's genes:** `ageing/all_cpgs_0.bin` … `_4.bin` (27 Dec 2026; since 28 Dec 2026 no longer in `source/`, to make room for whole introns: the owner keeps them, and `gencode/lab_panel.json`, in a private artifact, "DNA Explorer 3D – build data (private)"). Join the five parts in order, then gunzip: 40 MB. Little-endian: "GSE1", u32 n = 833,358,
      then whole columns: cg number u32[n], chromosome u8[n] (0–21, 22 = X, 23 = Y), hg38 position u32[n], level at 50 u8[9][n] (0–250 = 0–100%, 255 none), change per decade i16[9][n]
      (percentage points × 20, 0 = no clear change), stem cell states u8[12][n] (0–62 = 0–100%, 63 none). Tissue and state order as in ageing.js and stem.js. Sorted by position. The values are those of am/.
      With this file a new gene list needs no refit: `gencode/cpgs.py` cuts am/{c}.json from it (genes ±1 kb). 27 Dec 2026: 750,249 CpGs (before: 700,627); on chr 8 all 31,506 earlier records are identical, and every one sits on a CG of the genome.
    - The lists on the genome card (am/top.json) were made again on 29 Dec 2026 for all 58,487 genes, after rerunning `refit.py` on the same data: it gave every level and change of this file again, without one difference. A CpG that lies in several genes goes to a named coding gene first, then to a
      named RNA gene, then to an unnamed one; within a kind to the one whose start is nearest.
    - First version, kept for the record at the end of `before_gencode.txt` (tests.bin): `design.py` built the regression designs, `reg.c` fitted every CpG in every tissue: beta ~ age (centred at 50, per decade) + sex
      (GTEx) or + sex + ethnicity + plate (Hannum; one plate column was redundant, which moved no value by more than 0.3 points); breast uses women only. `stats.py`: Benjamini–Hochberg within a tissue, kept if FDR < 5%.
    - `locate.c.txt` places each probe's CpG on hg38 by its own sequence (894,512 of 896,166 placed; 258 of 258 clock CpGs already in the app
      land on the same base). `pack.py.txt` writes the 700,627 CpGs that lie in a panel gene or within 1 kb, `top.py.txt` the level-1 lists.
    - am/{c}.json = {n, d}: 37 base64 characters per CpG, layout at the top of ageing.js. Blood is Hannum; the other eight tissues are GTEx.
    - CpGs with a clear change: blood 91,558 · breast 426 · colon 49,787 · kidney 31 · lung 84,697 · muscle 5 · ovary 80,939 · prostate 9,513 · testis 2,003. More than on 26 Dec only because more genes are covered.
      The number follows sample size as much as biology, so tissues must not be ranked by it.
    - Some cell mix may remain: test-statistic inflation is 0.9–1.7, but 2.6 in lung and ovary and 2.8 in blood.
      Agrees with the published GTEx ageing
      analysis (Jain et al., Epigenetics & Chromatin 2024): ELOVL2 cg16867657 rises in all nine tissues, clearly in seven (breast and muscle have too few people). X, Y and mtDNA have no data.
12. Telomeres (telo.json, 100 KB; level 7) — scripts in `telomere/` (since 29 Dec 2026 in tests.bin):
    - Letters: T2T-CHM13v2.0 (GCF_009914755.1, ftp.ncbi.nlm.nih.gov/genomes). `ends.c.txt` cuts 300 kb off both ends of every chromosome;
      `build_telo.py.txt` finds where the repeats begin (last 100-base window from the tip with half its bases in TTAGGG or a one-letter variant)
      and keeps 3 kb of ordinary DNA + the whole repeat stretch, all written 5′→3′ towards the tip, and the nearest named protein-coding gene.
      CHM13 is a cell line, so its own telomere lengths (1.5–6.4 kb) are not shown; past them perfect repeats are drawn in the same register.
    - Length per chromosome end: Jain et al., Nat Commun 2026;17:4579 (doi 10.1038/s41467-026-71172-x), 2,311 people. Means are not tabulated:
      measured from the dots of Fig. 4a against its axis (±20 bp). Change per year, SE and n: Supplementary Data 7 of the paper (batch as a fixed effect),
      put in on 27 Dec 2026. It replaced Table S6 of the preprint: no end moved by more than 0.1 bases a year. The file holds no averages; the per-person lengths are only on the All of Us
      Researcher Workbench. Its "unadjusted" columns are the same numbers in Supplementary Data 5, 6 and 7 (sex, smoking, age), so at least two are misprinted: only adjusted ones are used.
      The study's batches differ in average length (ONT under 3 kb, PacBio about 3.5–5 kb): trust the order of the ends more than the lengths themselves.
      Mean of the 39 ends 4,230 bp at 47.5 years, −21 bp/year. 13p 14p 15p 21p 22p X Y cannot be told apart: they get that average, and the card says so.
    - Tissues: GTEx relative telomere length (gtexportal.org → Downloads → eGTEx → Telomeres; Demanelis et al., Science 2020), 24 tissues, 6,391 samples,
      straight line on ten-year age bands + sex; 13 of 24 change at a false-discovery rate < 5%. Values typed into `tables.py.txt`.
    - Newborn blood 7,986 bp: Karimian et al., Science 2024 (doi 10.1126/science.ado0431), another method: shown as a separate dot, never joined to the line.
    - Checked by test: letters of all 48 ends equal the genome; the tip always ends …GGTTAG-3′, the register telomerase leaves, at every age.
13. Disease mutations (mut/{c}.json, 25 files, 5.9 MB; mut/top.json = number per gene; the "Disease mutations" layer on levels 4–6) — scripts in `mutations/`:
    - ftp.ncbi.nlm.nih.gov/pub/clinvar: vcf_GRCh38/clinvar.vcf.gz (file date 2026-12-21), tab_delimited/submission_summary.txt.gz and variant_summary.txt.gz (names),
      plus the hg38 genome. Order: `flat.py` (genome to one flat file) → `parse.py` → `annotate.py` → `conditions.py` → `pack.py` → `check.mjs`.
    - Kept: pathogenic / likely pathogenic, at least one ClinVar star, reference and new allele of 51 letters or fewer: 336,315 variants; 336,175 lie in a gene drawn here
      (within 1 kb of its exons), 4,852 genes. Larger, uncertain, conflicting and benign ones are only counted per gene.
    - Record: 14 base64 characters (offset from the gene's first exon base − 1000; kind, likely flag, stars, letters; ClinVar variation ID; two condition indices) + a list for
      insertions and deletions. Layout and reader at the top of mutation.js. Indels are placed as far 3′ as they go, as in HGVS names.
    - Condition names: the one named on most of the variant's own pathogenic submissions, and a second if a third as common. No name is shown where ClinVar has only "not provided".
    - The effect is not stored: mutation.js changes the gene's bundled letters and reads codons, protein, stop and splice signals again. `check.mjs` does this for all of them on the app's own files:
      every changed exon and intron equals the genome with the same change made in it (0 differences), and protein names agree with ClinVar's in 279,701 of 281,430;
      the rest are another transcript (BBS1, SHANK3, TTN, G6PD…) or another way of writing the same thing. 483 matter only in another transcript: the card says so.
    - 349 of the 336,175 cannot be shown in 3D (348 lie outside the exons and introns); they still have a bead and a card. Until 28 Dec 2026 it was 1,322: the introns with a mutation in their middle are now whole.
    - RNA check (nonsense-mediated decay) wording: a stop more than 50 bases before the last exon junction.
    - AlphaGenome Variant Impact (AVI, PHRED scale) for the single-letter mutations: 4th element of a gene's record, 2 base64 characters per single-letter mutation in order
      (0 = none, else 1 + 50 × score). 181,458 scored; 113 have none: all mitochondrial, which the Atlas does not hold. The 94 that were new on 27 Dec 2026 were looked up on 29 Dec 2026. Looked up with Ensembl VEP; method and terms in `mutations/avi.md`,
      scripts `read_vep.js.txt`, `read_avi.py.txt`; `gencode/avi_from_live.py` carries the scores over to a new gene list. 98% score 20 or more (missense 98%, stop 99%, splice 100%, silent 83%, intron 84%); 0.4% below 10. Sickle cell: 11.8.
    - ClinVar changes weekly: rerun the scripts to refresh, and change REL in mutation.js.
14. Stem cell to tissue (stem.json, 1.2 MB, and 12 more characters per CpG in am/{c}.json; the "Stem cell to tissue" layer on levels 4–6) — script `stemcells/build.py.txt`, method and checks in `stemcells/method.md`:
    - Run after step 11: it takes the 37-character am/ records and makes them 49 characters. All inputs are on ftp.ncbi.nlm.nih.gov (listed at the top of the script).
    - am/ record, characters 38–49: methylation in ES, iPS, nerve precursors, HSC, MPP, LMPP, CMP, GMP, MEP, fetal tissue, adult tissue, cells from tissue; 0–62 = 0–100%, `/` = not measured. 432,023 of 750,249 CpGs have them (450K array only, no X, Y, MT).
    - stem.json: `states` (20 cell types), `q` (percentiles of log2 level per cell type over 15,522 protein-coding genes, for the rank), `g` (gene indices, as differences; 23,595 genes), `d` (42 characters per gene:
      2 per cell type = detection class × 1024 + level, then the progenitor and the mature cell furthest from the blood stem cell), `m` (older-array CpGs: 5 characters cg number, mesenchymal, neural).
    - `stemcells/sequencing.py.txt` (26 Dec 2026), run after build.py: for 2,834 genes the array found no RNA in ES and iPS cells, but sequencing of 18 other ES and 12 other iPS lines did
      (GSE73211, Choi et al. 2015). Those two cells then take the sequencing value, and the same probe's "off" elsewhere becomes "not measured" (9,018 values). Listed in `sq`; numbers of lines in `sn`.
      Tested on that study's separate set of 12 ES and 6 iPS samples: "off" confirmed (under 1 TPM) in 69 → 95% (ES) and 70 → 97% (iPS); rank correlation 0.80 → 0.87 and 0.81 → 0.89.
    - Other checks against studies the app does not use: blood cells against GSE107011 (Monaco et al. 2019), rank correlation 0.85–0.89, "on" confirmed in 94–96%; ES and iPS methylation against
      GSE59091 (Butcher et al. 2016), 406,868 CpGs, r = 0.986 and 0.988. Progenitor methylation (GSE63409), mesenchymal, neural and fetal RNA have no such check yet.
    - Beware: "undifferentiated" contains "differentiated" when picking samples by their description.
15. Cover picture (thumb.png, 1200×630; the `artifact-thumbnail` link in index.html): `cover/cover.py.txt` renders GAPDH from the app itself, without the interface, and adds the title
    (`cover.py GAPDH 3 .56 .1 25.5 0.4 -2.4 60 thumb.png`; needs the local site on port 8765, Chrome, and the npm packages @fontsource/space-grotesk and @fontsource/inter).
16. `npm i three@0.160.0 esbuild` then `npx esbuild main.js --bundle --minify --format=iife --outfile=dist/app.js`

## Transcription factors (28 Dec 2026, levels 4–6 and 8)
`tf.js`, `tfscene.js`; scripts and checks in tests.bin under `test/tf/`. 24,188,846 places of 267 factors, exact to the base, in 224 files of about 110,000 places by place in the genome plus one table, 102.6 MB, all assets like the atlas (ids `TFBS` and `TFTAB` in tf.js, written by `index.py`).
1. Source: UniBind 2021, human, Robust collection, `hg38_compressed_TFBSs.bed.gz` (files of 14 Sep 2022; CC BY 4.0): 97,435,588 rows, 2,855 experiments. 57,256 rows on patches and other sequences are left out. `read_bed.c` reads it.
2. `cells.py`: 984 spellings of cells and treatments → 154 cell types with a tissue, by hand rules. Names that say too little stay together as "Cells not named clearly".
3. `tables.py`, `jaspar.py`: 268 names → 267 genes of the app (OCT4 = POU5F1, T = TBXT, ARNTL = BMAL1), family from JASPAR. Three of the 322 motifs were withdrawn from JASPAR (MA0503.1, MA0513.1, MA1622.1): NKX2-5 and SMAD3 have others, SMAD2 has none left.
4. `merge.c`: places of one factor that overlap by half or more become one, at the position seen in most cell types, with all cell types. 18.6 million were seen in one cell type only.
5. `pack_tf.py`: file = JSON with `from`, `to`, `n` and four gzip streams: steps and strand, kind (factor, motif, length), number of cell types, which ones. `logo.c`, `logo.py`: the letter pattern on the card is counted from the genome's letters at the places themselves; its agreement with JASPAR's own pattern is kept too (median correlation 0.93; under 0.7 the card says so).
6. Checks: every place and all 41,333,219 cell entries read back through tf.js equal the merged table (`check_tf.mjs`); the letters under the places fit the motif best exactly there for 318 of 319 motifs, one base to either side fits worse (`check_places.py`; the exception is MECOM); 30 random stretches of 30 kb hold the same 23,597 rows in UniBind's region service (`check_api.py`); `test/u5.py`: places shown in random genes on chromosomes 11, 21 and X in every view, against the table and hg38.
Rules on the page: nothing is hidden at first; the filter "seen in at least 2, 5 or 10 cell types" says how many factors were tested in fewer. A UTR is shown as DNA while this layer is on. Where places overlap, one protein is drawn, the one seen in most cell types. Shapes follow the family, not a measured structure. The search shows two failed tries, then the landing; Sox2 and Oct4 were counted at 84–97 (Chen et al., Cell 2014).

## Enhancers (29 Dec 2026, level 9 and a note on the cards of levels 4–6 and 8)
`enhancers.js`, `enhscene.js`; scripts and checks in tests.bin under `test/enh/`. 1,253,871 enhancers with 3,527,437 predicted links to 19,988 genes, in 79 files by place in the genome plus one table, 40.5 MB, all assets like the atlas (ids `ENH` and `ENHTAB` in enhancers.js, written by `index3.py`).
1. Sources: ENCODE Registry of candidate cis-regulatory elements V4 (Moore et al., Nature 2026, doi 10.1038/s41586-025-09909-9), the 1,718,669 elements of class pELS and dELS; ENCODE-rE2G links (Gschwind et al., Nature 2026;657:179, doi 10.1038/s41586-026-10781-4), the 1,458 files "thresholded element gene links" of the DNase-only model
   from encodeproject.org (release of June 2024): 116,965,017 rows. Without the 24,788,790 rows of a gene's own promoter these are 92,176,227 links, the number of the paper.
2. `groups.py`: 369 cell and tissue types → 16 parts of the body, by hand rules. `links2.cpp`: a linked stretch counts for every registry enhancer of which at least half lies in it (82,203,175 rows; 9,491,497 lie on none; 481,555 name one of 144 genes the app does not have). Per enhancer and gene it keeps the number of cell types,
   that number per part of the body, the three types with the highest score, and that score.
3. `pack_enh.py`: leaves out 567 links to another chromosome and 38 over 5 Mb long; file = JSON with gzip streams (steps between enhancers, length, registry number, links per enhancer, genes, numbers). Distances on the page run from the middle of the enhancer to the start of the canonical transcript.
4. Checks: `check_enh.mjs` reads all links back through enhancers.js (none wrong), and all links of every gene through `enhOf()`; `x3.py` compares the page's cards, filters, loop and notes with the merged table on random genes, `x4.py` tests the ways in and out, `x2.py` takes pictures at several window sizes.
5. Known enhancers (29 Dec 2026, positions of the variants from Ensembl): found are the lactase enhancer (rs4988235 → LCT, in three gut cell types), rs12740374 → SORT1 (72 cell types; CELSR2 and PSRC1 in more), the beta-globin control region → HBB, HBG1, HBG2, HBD, HBE1, and the erythroid enhancer of BCL11A (rs1427407, 2 types; the whole stretch 49).
   Not found: rs1421085 in FTO → IRX3 or IRX5, rs6983267 at 8q24 → MYC, and the limb enhancer of SHH (ZRS), 979 kb away (chr7:156,791,133–156,791,771, placed by the eight ClinVar mutations in it; `known2.mjs`). The model's paper names three MYC enhancers almost 2 Mb away that it misses too.
Rules on the page: always called predicted; the card gives the model's own test result (7 in 10 known links found, 58% of predictions right, in one blood cell line). The line of the DNA is to scale; the loop keeps its length but its proteins are a drawing. Methylation and transcription factors on the card come from the atlas and UniBind at the enhancer's place.
Counts per gene add up over 369 cell types; within one type a gene has about six. Genes without a link: ENCODE used one start for each of 20,678 genes, so most RNA genes were never asked: of the 19,988 genes with links, 18,384 are protein-coding and 1,604 lncRNAs.


## All regulatory elements (2 Jan 2027)
`elements.js` (files, types, words, cards), `elscene.js` (drawing), the wiring in main.js ("regulatory elements"). Every element of ENCODE's registry V4, 2,348,854 of eight types, 627.4 Mb, none overlapping another: 47,532 promoter-like, 249,464 and 1,469,205 enhancer-like near and far from a start, 79,246 CA-H3K4me3, 126,034 CA-CTCF, 26,102 CA-TF, 245,985 CA, 105,286 TF. Type, colour and order as in SCREEN, colours a little lighter.
1. Sources: `https://downloads.wenglab.org/Registry-V4/GRCh38-cCREs.bed` (the same bytes as the copy the enhancers came from) and `https://downloads.wenglab.org/Human_Silencers.tar.gz`: REST-Enhancers 2,533, REST-Silencers 2,254, STARR-Silencers.Robust 5,468, .Stringent 549, together 9,972 elements, the number in Moore et al. 2026. The archive also holds silencers predicted by other groups; those are not shown.
2. `enh/pack_ccre.py` writes 71 files of about 32,768 elements in order of place, 9.5 MB in all (format in its head); `enh/check_ccre.mjs` reads all of them back through elements.js and compares every row, type and silencer mark with the two sources, and 1,440 windows with a plain search.
3. Strand (level 3): switch in the left panel, off at first. Nine lanes in the wide groove, one for each type and one for silencers; a stripe is at least 550 letters long so that it can be seen. Levels 4 to 6: a trough under the DNA in the type's colour, on at first, switched with "Elements" (remembered in the browser as `gse.elements`); a silencer has a broken white line. Where elements crowd (a long gene zoomed out) the rarer type stays on top, and zooming in shows each. Level 8: a note when the base pair lies in one.
   The view of exons and introns shows the troughs under the row (not under the finished RNA). On the card of one base pair the element stands before "The atoms".
4. Region card: a row with the count of each type. Download: `regulatory_elements.csv`.
5. Tests: `test/t_elements.py` (every view against ENCODE's table, positions on both strands, switches, screen sizes), `test/t_download.py`.
What it does not say: a type is a signal summed up over 1,679 samples, not a job proven; silencers come from 29 REST experiments and one test in K562 cells, so most are missing.

## Predicted impact of every change (2 Jan 2027)
`impact.js` (reader, colours, words), `impactscene.js` (drawing), `impactdata.js` (index, written by pack_site.py; with an empty index no button, card or file appears). The AlphaGenome Variant Impact (AVI) score, PHRED scale, of every single-letter change in exons, 30 letters beside them and 1,000 letters before each start: 170,223,260 letters, 510,669,780 scores, in steps of 0.5; enhancers under 6. Mitochondrial DNA has none.
1. Source: `avi_scores_snvs_tabix.zip` of the AlphaGenome Atlas (88.5 GB, read on 2 Jan 2027 from https://deepmind.google.com/science/alphagenome/_/download/atlas/avi_scores_snvs_tabix.zip). `test/avi/fetch.py` reads it in pieces that can be resumed (26 minutes) and keeps 3 bytes per letter of hg38 (`avi_fill.c`): 8,812,917,339 scores, that is three for each of the 2,937,639,113 known letters of chromosomes 1-22, X and Y; no row refused, no reference letter different.
2. Checks: `test/avi/check_known.py`: all 181,458 scores that the page already had for ClinVar's variants (through Ensembl VEP) agree within the rounding. 10.6% of all changes reach 10 after rounding, 1.06% reach 20, 0.106% reach 30, as the scale promises. `test/avi/check_impact.mjs`: every packed score read back with the page's own code, none different, no letter missing.
3. `test/avi/pack_site.py`: 436 files of 400,000 letters, 363 MB.
4. Page: button "Impact", off at first. Gene, exons and introns, parts, pieces: a skyline above the DNA, each letter with the highest of its three scores, lines at 20 and 30, full height at 50; where one column holds many letters its solid part is their average and the faint tip the highest; under the magnifier three bars for each letter in the colour of the new letter; at the atoms the three scores. The list "Most sensitive letters" keeps 12 letters between entries. Download: `predicted_impact.csv`.
5. Test: `test/t_impact.py` against the table as read (with `FAKE=1` against the made-up one of `make_fake.py`): genes, exon columns, parts, pieces, one base pair, both strands, the list, the download.
6. **Enhancers (same day):** `test/avi/pack_elements.py` adds the letters of ENCODE's promoter-like and enhancer-like elements (PLS, pELS, dELS) that are not in the files above: 411,734,030 letters in 2,073 files of 200,000 letters, 839 MB, and one index file (95 KB) that is loaded when the scores are first asked for (`impactmore.js` names it; empty = off). Together 581,957,290 letters and 1,745,871,870 scores, all read back by `check_impact.mjs`, none different. The other five types are treated under 7: among their letters outside exons and promoters 0.2 to 1.0% reach 20 (PLS 8.4%, pELS 2.8%, dELS 2.2%, DNA that is neither element, exon nor promoter 0.16%).
   Shown in introns, in DNA without a gene, and as a small skyline with the highest and the average score on the card of every such element (strand, gene, helix, enhancer view). A download leaves the table out above 2 million scored letters.
7. **The other five types (same day):** only elements with at least one letter that reaches 20 (stored value, so 19.75 or more), then the whole element: 174,947 of 582,653 (CA-H3K4me3 28,082 of 79,246; CA-CTCF 43,340 of 126,034; CA-TF 11,229 of 26,102; CA 74,759 of 245,985; TF 17,537 of 105,286). `test/avi/pack_kept.py` adds their 42,984,895 letters that are not in the files above: 730 files of 60,000 letters, 89 MB, and writes one index for all elements. The card of every other element of these types says that no change there reaches 20. Together 624,942,185 letters and 1,874,826,555 scores; `check_impact.mjs` reads all of them back and applies the rule to every element again: none different, missing or too many. Shares of strong letters counted in these elements are high by selection; don't compare them with other DNA.
Terms (read 2 Jan 2027, last changed 6 Nov 2026): these plain scores may be shared and adapted; not for clinical use. The breakdown by feature, the splicing scores and values from the API are for non-commercial use only and are not used here.

## Any place in the genome: search, card, downloads (29 Dec 2026)
- **Search** (`find.js`): besides gene names it reads `chr7:156,791,000-156,792,000` (also `7:140453136`, three columns as in BED, `chr2:1.5-3.2 Mb`, `NC_000007.14:g.…`, `1-55051215-G-GA`), `chr22`, bands (`8q24.21`, `17q21`, `Xq`), rs numbers and CpG numbers. A RefSeq number of another genome version is refused with a message. `test/t_find.mjs` holds the forms tried.
  - rs numbers: every row of ClinVar's VCF (21 Dec 2026) and of the GWAS Catalog's association file (Dec 2026) with an rs number and a place: 3,068,317 numbers. Places of one number within 60 bases count as one (indels are written differently). 32 assets, cut by number; per row the place (counted through all chromosomes), what ClinVar says (bits), and for the GWAS Catalog the number of results, −log10 p and trait of the strongest. CpG numbers: the 833,358 array CpGs with data here, 8 assets. `idx/index_rs.py`, `idx/pack_idx.py` (reads every file back).
  - Two or more gene names, separated by spaces, commas or lines, open the list on the genome card.
- **Card** (`place.js`, `openPlace()` in main.js): level 3, with a golden sleeve on the strand. Up to 5 Mb everything is read at once, up to 20 Mb on a click, beyond that genes only. A link `#chr7:156791000-156792000` opens it on a site of one's own.
- **Downloads** (`export.js`): one ZIP for a region, a gene (with 1,000 bases on either side, its RNA, and all enhancers predicted to act on it) or a list of up to 500 genes. CSV counts from 1 with both ends included, BED from 0. README.txt in the ZIP names source, version and terms of every file, and says so when a part could not be loaded. On claude.ai files are saved through the `downloads` capability, which people who are not signed in don't have: they get a Copy button per file. On a site of one's own it is a normal download.
  - Letters, on claude.ai: from the assets where they are, from the gene view's files for genes without a long intron and the 1,000 bases beside each gene. One FASTA record per stretch the page holds, so nothing is filled in.
  - Checked by `test/t_download.py` against the sources: letters with hg38, exons with struct/, enhancers with ENCODE's list, factor places with the merged UniBind table, CpGs with hg38 and the pooled atlas, reference letters of mutations with hg38, RNA, coding sequence and promoter with hg38.
- **All enhancers:** enhancers.js knew only the 1,253,871 with a predicted gene. The other 464,798 of the registry's 1,718,669 are in 24 small assets now (`enhAll()`, `enh/pack_rest.py`) and count on the card, in downloads and in gaps.json.

## DNA without a gene, and the strand to scale (29 Dec 2026)
hg38 has 3,088.27 Mb on chromosomes 1–22, X and Y. 66.9% lies in genes and is drawn to scale; 63.0% can be read letter by letter on claude.ai (first to last exon and 1,000 bases on either side), all known letters on a site of its own (next section but one); 33.1% holds no gene of our list, 149 Mb of it letters that hg38 doesn't know. It is not empty: 331,793 enhancers (19.3% of the registry) and 21.1% of the factor places lie in it.
Level 3 draws these stretches as grey bands with their coordinates. "Shortened" (the default) closes them up; "To scale" (`setWhole()` in main.js) draws every base, with a mark every million bases in the long ones and a button that skips to the next gene. Each layout has its own fold: fold.json and fold_whole.json, both by the scripts in `fold/` (`FULL=1` for the second). `gaps.json`: per stretch thousands of unknown letters, enhancers, factor places (`idx/gaps.py`).
Tests: `t_strand1.py` to `t_strand3.py`.

## Genes inside a chromosome (29 Dec 2026, level 2)
`loops.js`: each chromatid is one continuous path from the first to the last base. A point's height follows its base pair (off by 0.16–0.32% of the length on average, at most 1.13%), so a gene's place along the chromosome is real. The side it faces and its depth are simulated; the note on the page says so. Shape after Gibcus et al., Science 2018 (Hi-C of dividing chicken cells): loops of 400 kb on average with loops of 80 kb on them, around a scaffold that turns once in 12 Mb. Pseudo-random but fixed, different for the two chromatids. All genes shown are tubes in their colour; one under 10 kb is drawn 10 kb long.
Button "Genes inside" opens the whole chromosome; the cut-away at 4× zoom shows the same path. `t_loops.mjs` checks continuity, height and that it stays inside the chromatid; `t_inside.py`, `t_inside2.py` the view, the gene under the pointer, the golden mark of a searched place, phones.

## Modules
main.js (strand level, cards, level switching + zoom transitions, reference-methylation selector) · karyo.js (levels 1–2, overlay ticks) · loops.js (the DNA thread inside a chromosome) · find.js (what the search understands besides genes) · place.js (what is known about any stretch) · export.js (downloads) ·
genescene.js (level 4: the gene with its zoom, its parts on one line with the predicted bends, bend track, reference-methylation collars) · anatomy.js (gene regions, shared helpers, level 5 exons and introns, each a way into level 6) ·
overlay.js (patient overlay: reads a DEG table — CSV/TSV/XLSX/.gz, DESeq2/edgeR/limma headings — in the browser only: no network, no storage,
nothing in the address; matching, thresholds, colours, panel, simulated example) ·
region.js (level 5 promoter / UTRs / terminator: overview track + sliding sequence magnifier, CpGs coloured by the reference;
wedge-model curvature that bends the magnified helix in every gene’s promoter and termination region) ·
piece.js (level 6: one exon or intron: overview + magnifier on the bent helix, codons with their amino acids, splice signals; steps on to the
neighbouring piece past either end; the ends of an intron over 1,200 bases are enlarged on the overview, the rest is to scale; scroll over the helix reads on base by base, dragging or scrolling on the overview travels fast) · piecedata.js (level 6 data: pieces of a gene, bases, codons, splice signals, and the helix path: wedge
steps where there are letters, the ab/ bends with average twist where there are none) · atoms.js (level 8: joined base pairs and the amino acid chain, atom by atom) · letters.js (the letters of all genes, introns included, and on a site of its own of the whole genome) · freedna.js (DNA between the genes' views, in parts, for the helix and the atoms) ·
ageing.js (methylation with age: file decoder, the slider bar, the card section with its chart and tissue comparison) · beads.js (the CpG beads on
stems of levels 4–6; colour shows the methylated share, height the change since the youngest age, or the share on 0–100%) ·
mutation.js (disease mutations: file reader, the change made on the gene's own letters, its effect in words, the bar, the card section, the list of well-known ones) ·
atlas.js (levels 4–6 and 8: the Human Methylation Atlas for every CpG of the genome in ten cell types, read from the artifact's assets) ·
tf.js (transcription factors: file reader, the ten families, the bar, the card with the letter pattern) · enhancers.js (enhancers: file reader, bar, card) · enhscene.js (level 9: the gene's neighbourhood to scale, arcs, the loop with its proteins) · tfscene.js (one schematic protein per family, fitted to the grooves of the helix, and the search for its place) ·
stem.js (stem cell to tissue: reader of stem.json, the bar, the two-column ladder of promoter methylation and RNA, the sentences above it) ·
rna.js (level 4, with the stem cell layer: one polymerase that copies the gene once, lets the RNA go and disappears; picking a cell runs it again, none if no RNA was found in that cell; the amount is on the card) ·
telo.js (level 7, one telomere: strand that folds into the t-loop, shelterin, magnifier out to the 3′ overhang, telomerase and cell-division animations) ·
telocard.js (its card, charts, and the lists of chromosome ends on levels 1 and 2) ·
cellscene.js · content.js · nucleo.js (level-3 nucleosome lens) · strandfold.js (collapsible panels: a DNA strand on each panel's top border folds it into a small piece of strand at a screen edge, and so does the – button beside each box's ×) · intro.js (opening zooms over level 1: a cut-away cell → its nucleus → the chromosome territories → level 1)

## Data sources
Genes, names, exons: GENCODE v50 (ftp.ebi.ac.uk/pub/databases/gencode) · NCBI gene_info and GeneRIF, HGNC · MANE Select 1.5. Genome: GRCh38, GenBank GCA_000001405.15. Stem cell to tissue: GSE31848, GSE30653, GSE30652 (Nazor et al., Cell Stem Cell 2012) · GSE63409 (Jung et al., Nature Communications 2015) · GSE74246 (Corces et al., Nature Genetics 2016). Disease mutations: ClinVar (NCBI; Landrum et al., Nucleic Acids Res), release of 21 December 2026. Trait results by rs number: NHGRI-EBI GWAS Catalog, release of December 2026 (EMBL-EBI terms of use). Predicted impact: AlphaGenome Variant Impact scores (Google DeepMind; Cheng et al., AlphaGenome Atlas, medRxiv 2026) via Ensembl VEP. Telomeres: T2T-CHM13v2.0 · Jain et al. 2026 · Karimian et al. 2024 · Demanelis et al. 2020 (GTEx) · Griffith et al. 1999 and Doksani et al. 2013 (t-loop) · de Lange 2018 and Takai et al. 2010 (shelterin) · Zhao et al. 2009, Ghanim et al. 2021, Barthel et al. 2017 (telomerase). Methylation with age: GTEx EPIC arrays (Oliva et al., Nat Genet 2023, GSE213478) and whole blood (Hannum et al., Mol Cell 2013, GSE40279). 5′ splice-site consensus: Roca et al., Genome Res 2008; branch-point motif yUnAy: Gao et al. 2008 ·
UniProtKB reviewed human, release 2026_04 (CC BY 4.0) · hg38 cytobands (UCSC via bioframe) · Illumina 450K and EPIC hg38 CpG-island annotation
(Zhou lab InfiniumAnnotation) · clock CpGs and their directions (biolearn: Horvath 2013, Hannum 2013, PhenoAge 2018, DunedinPACE 2022; the weights are left out) ·
reference methylation: Human Methylation Atlas (Loyfer et al., Nature 2023; whole-genome bisulfite sequencing of sorted healthy
cells; GSE186458, hg38) — granulocytes, T cells, hepatocytes, neurons, skeletal muscle. A reference, not a measurement of
any sample. · 3D fold: Hi-C subcompartments of GM12878 (Rao et al., Cell 2014, GSE63525) lifted with the UCSC hg19ToHg38 chain;
inactive-X superdomains and superloops (Rao 2014; Darrow et al., PNAS 2016); contacts SHH–ZRS (Lettice 2003), FTO–IRX3/IRX5
(Smemo 2014; Claussnitzer 2015), 8q24 rs6983267–MYC (Pomerantz 2009). Chromosome territories (Cremer & Cremer 2001).
A representative fold, not a measured structure. · Opening zoom: organelle sizes roughly to scale; chromosomes toward the centre or the edge as measured in human lymphoblasts (Boyle et al., Hum Mol Genet 2001; list in `intro.js`). · Intrinsic curvature: wedge model (Bolshoy et al., PNAS 1991; values from Goodsell & Dickerson,
NAR 1994);
mapped bends in MYC and IGHM (Ohki et al. 1998; Kumar & Leffak 1989) and the β-globin region (Wada-Kiyama & Kiyama 1996).

· Enhancers: ENCODE cCRE Registry V4 (Moore et al., Nature 2026), ENCODE-rE2G (Gschwind et al., Nature 2026)
· Transcription factors: UniBind 2021 (Puig et al., BMC Genomics 2021;22:482; CC BY 4.0), JASPAR (CC BY 4.0), Lambert et al., Cell 2018;172:650 (number of human factors), Chen et al., Cell 2014;156:1274 (the search).

## Terms for reuse (checked 29 December 2026)
None of this is legal advice. Every source is named on the page and in each download.
- GEO: NCBI puts no restriction on GEO data, but a submitter may claim rights, so each record and paper was read. None of the ten GEO records states a restriction on its processed files.
- Human Methylation Atlas (GSE186458): processed files public on GEO; article CC BY 4.0. The raw reads are under controlled access (EGA EGAS00001006791) and are not used. The authors' programs (wgbstools, UXM) have a research-only licence and are not used either: the .beta files are read by `mat.c`.
- GTEx arrays (GSE213478): the consortium keeps the IDAT files behind dbGaP because they could identify donors. The page uses the public processed table only and holds levels and slopes over groups, never a donor's values. Keep it so.
- GSE40279, GSE31848, GSE30653, GSE30652, GSE74246, GSE73211, GSE63525: public GEO files, group results only. The papers' text and figures belong to their publishers and are not copied. GSE63409: paper CC BY 4.0.
- Epigenetic clocks: DunedinPACE is for research use, commercial use only through TruDiagnostic (its GitHub page); Horvath's clock and PhenoAge have been licensed to companies. So meth/*.json holds each CpG's direction (1 or -1) and no weights, and nobody can compute a score from this page.
- T2T-CHM13: public domain. Roadmap Epigenomics: free to use and publish. AlphaGenome Variant Impact: see mutations/avi.md. UniBind, JASPAR, UniProt: CC BY 4.0. ENCODE: free to use, cite. ClinVar: name the source, not for diagnosis.

## Every known letter, with or without a gene (2 January 2027, on a site of its own only)
claude.ai has no room for it, so all of this hangs on `ALL` in letters.js, which is true only where index.html names `window.DATA_DIR`. Without it the page is as before.
- **Files:** `gencode/rest.py`: whatever by_place.py's letter files don't hold, 1,055,276,756 known letters in 131 binary files (264 MB, `data/<id>.bin`, 2 bits a letter, the layout is described in the script), and a list of the 1,002 stretches that hg38 doesn't know (150,630,720 letters, N and 99 mixed codes). `lettersHeld()` asks both sets, the one that fits the place first.
- **Checked:** `test/let_all.mjs` reads the whole genome through letters.js itself: all 3,088,286,401 letters equal hg38.
- **View:** `freedna.js` cuts what lies between the genes' own views (last exon + 1,000 bases to 1,000 bases before the next first exon) into parts of about 50,000 letters and makes the same object as piecedata.js, so the helix (level 6) and the atoms (level 8) show it. `G[-2]` is the record that stands in for a gene, `lvGene` is −2 (`FREE`). Layers that go by place work: array CpGs, sequenced CpGs, transcription factors, enhancers. Mutations and stem cells are hidden, since they belong to genes.
  - Bends: the same wedge model, worked out in the browser when a part is opened. Parts with nothing but unknown letters are skipped, and the button says how much is skipped. One cannot walk from atom to atom over an unknown stretch.
  - 5.2% of the genome lies in a gene's full extent but outside the one transcript drawn. There the card says so and names the gene, and never calls it DNA without a gene.
  - Ways in: "Read the letters here" on the card of any place, "Read on before/after these 1,000 letters" on a promoter or termination region, a CpG on the card.
- **Downloads:** letters.fa is one record of the whole region.
- **Tests:** `t_free.py` (273 random parts on all chromosomes, 12.1 million letters, places, unknown letters, atoms, walking over an end, layers, going back: 0 faults), `t_download.py` with `SITE_DIR` (58 regions and genes on all chromosomes, 4.3 million letters, 0 faults), `t_noall.py` (the page without `DATA_DIR`), `serve_site.py`.
- **Without WebGL** the page used to stay at "Loading" for ever. It says now what is missing (`t_nogl.py`).
- Fixed on the way, for genes too: right after opening a piece, the letters under "Under the magnifier" on the card were one base further than the helix. They agree now.

## A site of its own
`blob.js` is the only place that asks for the large files: `/_blob/<id>` on claude.ai, or the folder that index.html names in `window.DATA_DIR`. `test/site.py` (in tests.bin; `page.py` for index.html and the code alone) puts the whole site together (1,660 files, 1.56 GB; every file checked against the checksum of the published version), with an index.html for a normal web server; `test/t_site.py` opens it on a plain server in a sub-folder. It needs no server program and no key.

## Claims on the page against their papers (2 January 2027)
Every sentence on the page that names a paper was held against that paper: 23 in full text, 2 through a web reader, 8 by their abstracts because PubMed Central gives no text for them. Corrected: where the nucleosome-free gap of a promoter lies (around the start, not before it; the drawing moved by 40 bases), what silent promoters look like, the curved DNA before MYC (450 to 1,700 bases upstream, not right at the promoter), which cell lines kept the row of bends, the spread between sequencing batches behind the telomere averages, and what DunedinPACE estimates. The list is in the project's `reading-list.md`.

## Replaced scripts
`before_gencode.txt` (in tests.bin) holds, one after another (and at its end the first version of the ageing fits), the scripts of the versions before 27 Dec 2026 that `gencode/` replaces (gene list, names, exons, cards, sequences, introns, bends, CpG islands, reference methylation).
