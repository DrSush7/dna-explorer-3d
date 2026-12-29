import { PG_NOTES } from './pseudonotes.js';
// Composes the text of a gene card from its compact record.
// Levels: index 0..4  ↔  log2FC −4, −2, 0, +2, +4

export const REGION_LABEL = {
  nucleus: 'Nucleus', chromatin: 'Chromatin — DNA in the nucleus', nucleolus: 'Nucleolus — the ribosome factory',
  nenv: 'Nuclear envelope', speckle: 'Nuclear speckles & bodies', mito: 'Mitochondrion',
  mito_im: 'Mitochondrial inner membrane', mito_om: 'Mitochondrial outer membrane', mito_mx: 'Mitochondrial matrix',
  er: 'Endoplasmic reticulum', golgi: 'Golgi apparatus', lyso: 'Lysosome', perox: 'Peroxisome', lipid: 'Lipid droplet',
  endo: 'Endosomes', synapse: 'Synapse & nerve-cell projections', cilium: 'Cilium', vesicle: 'Vesicles & granules',
  centro: 'Centrosome & spindle', cytosk: 'Cytoskeleton', ribosome: 'Ribosomes', junction: 'Cell junctions',
  ecm: 'Extracellular matrix', secreted: 'Secreted — acts outside the cell', pm: 'Cell membrane', cyto: 'Cytoplasm',
};

const AA = { A: 'alanine', R: 'arginine', N: 'asparagine', D: 'aspartate', C: 'cysteine', Q: 'glutamine', E: 'glutamate', G: 'glycine', H: 'histidine', I: 'isoleucine', L: 'leucine', K: 'lysine', M: 'methionine', F: 'phenylalanine', P: 'proline', S: 'serine', T: 'threonine', W: 'tryptophan', Y: 'tyrosine', V: 'valine' };

const SEG = { V: 'variable (V)', D: 'diversity (D)', J: 'joining (J)', C: 'constant (C)' };
const CHAIN = { IGH: 'antibody heavy chain', IGK: 'antibody kappa light chain', IGL: 'antibody lambda light chain', TRA: 'T-cell receptor alpha chain', TRB: 'T-cell receptor beta chain', TRG: 'T-cell receptor gamma chain', TRD: 'T-cell receptor delta chain' };

function kb(d) { return d < 1000 ? `${d} bp` : d < 1e6 ? `${(d / 1000).toFixed(d < 10000 ? 1 : 0)} kb` : `${(d / 1e6).toFixed(1)} Mb`; }
function list(a) { if (!a || !a.length) return ''; if (a.length === 1) return a[0]; return a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
function lc(s) { return s ? (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s) : s; }

// ───────── protein classes ─────────
// each entry: [−4, −2, +2, +4]; `$S` = symbol, `$N` = protein name, `$P` = optional pathway clause
const PC = {
  enzyme: [
    'With so little enzyme, the reaction it catalyses becomes a bottleneck: substrate can pile up and product runs short$P.',
    'Many enzymes have spare capacity, so cells often cope; the shortfall shows when demand is high.',
    'More enzyme can push more flux through this step, provided substrate and cofactors keep up — often a sign the cell is leaning on it$Q.',
    'A strong push on this step. Sustained overproduction can drain the substrate pool and over-supply the product.'],
  oxphos: [
    'Part of the respiratory chain, so a deep drop can stop its complex assembling: ATP output falls, cells lean on glycolysis and more reactive oxygen species leak out.',
    'The respiratory chain has some reserve, so effects mainly show under high energy demand — muscle, heart and brain.',
    'More respiratory-chain capacity is being built, usually alongside mitochondrial biogenesis or higher energy demand.',
    'A strong push on oxidative phosphorylation — intense mitochondrial biogenesis, or compensation for a struggling respiratory chain.'],
  ribo: [
    'Fewer ribosomes can be assembled, cutting protein-making capacity; shortages of ribosomal proteins also trigger p53-driven stress responses.',
    'Slightly fewer ribosomes; growth and protein synthesis slow under demand.',
    'Ribosome production is stepping up, as in growing or proliferating cells.',
    'Ribosome production is ramped up hard — a signature of fast growth or proliferation.'],
  ribo_mt: [
    'Mitochondrial ribosomes can’t assemble properly, so the 13 respiratory proteins encoded in mtDNA run short and energy production falls.',
    'Mitochondrial protein synthesis slows under demand.',
    'More mitochondrial ribosomes — part of mitochondrial biogenesis.',
    'Strong mitochondrial translation capacity, typical of high oxidative demand.'],
  histone: [
    'Fewer of these histones are made, so chromatin packaging loosens or relies on variant histones, changing which genes are accessible.',
    'Somewhat less histone supply for packaging DNA.',
    'More histone output — usually a sign of DNA replication in dividing cells.',
    'Very high histone output, typical of rapidly dividing cells.'],
  epigenetic: [
    'The chromatin marks this protein writes, reads or erases are disrupted, so gene programmes that depend on them can drift — a feature of epigenetic ageing.',
    'Partial loss; epigenetic marks erode gradually over many cell divisions.',
    'More of this chromatin regulator; the marks it controls are being reinforced.',
    'Strong overexpression can over-deposit or over-remove marks and switch whole gene programmes on or off, as in some cancers.'],
  tf: [
    'Its target genes lose a key regulator: programmes it activates shut down, and genes it normally represses may switch on.',
    'Target genes respond partially; transcription factors are often dose-sensitive, so even halving can matter.',
    'The programme this factor controls is being pushed harder.',
    'A strong drive on its target programme, which can rewire which genes the cell keeps on — and even shift cell identity.'],
  signal: [
    'Much less of this messenger is released, so cells that respond to it get a weak signal.',
    'A weaker signal to target cells.',
    'More messenger is being released; target cells receive a stronger signal.',
    'A strong, persistent signal to target cells. For inflammatory messengers this means sustained inflammation; for growth factors, sustained growth signalling.'],
  channel: [
    'The membrane becomes much less permeable to the ions this channel conducts, disturbing electrical signalling, volume control or secretion depending on the tissue.',
    'Less ion flow when the channel opens; cells may compensate with other channels.',
    'More channels means more ion flow when they open.',
    'Strongly increased ion flow can make cells hyper-excitable or leaky.'],
  transporter: [
    'Its cargo crosses the membrane much more slowly, so it can build up on one side and run short on the other.',
    'Reduced transport capacity; noticeable when demand for the cargo is high.',
    'More transport capacity — cells are taking up or exporting more of this cargo.',
    'Strong transport capacity; cargo levels on the two sides of the membrane can shift substantially.'],
  receptor: [
    'Cells become largely deaf to the signal this receptor detects: the signal may still be present, but little gets inside the cell.',
    'Responsiveness drops; strong signals still get through.',
    'Cells become more sensitive — the same signal produces a bigger response.',
    'Strong over-sensitisation; persistently high receptor levels can keep the pathway switched on.'],
  kinase: [
    'The phosphorylation signal it sends is weakened, so the proteins it normally switches stay in their default state.',
    'A weaker signal down its pathway.',
    'More capacity to send its signal; the pathway is more easily switched on.',
    'Strong kinase capacity pushes its pathway toward ‘on’ — over-active kinases are common drivers of disease and common drug targets.'],
  phosphatase: [
    'The phosphate marks it removes stay on, so the pathways it switches off stay active for longer.',
    'Its pathways are switched off more slowly.',
    'More capacity to switch its target pathways off.',
    'Strong phosphatase activity damps the signalling pathways it controls.'],
  dnarepair: [
    'DNA damage this protein helps fix is repaired more slowly, so mutations and chromosome breaks accumulate faster.',
    'Reduced repair capacity; damage builds up under stress.',
    'Repair capacity is raised — often a response to ongoing DNA damage or rapid division.',
    'A strong repair drive, usually reflecting heavy DNA damage or replication.'],
  proteostasis: [
    'Protein quality control weakens: the misfolded or damaged proteins it would refold or tag for destruction start to build up.',
    'Somewhat slower clearance of damaged proteins.',
    'Quality control is stepping up, a common response to misfolded proteins.',
    'Quality control in overdrive — commonly a stress response to protein damage.'],
  ecm: [
    'Less of this matrix component is laid down; tissue loses strength, elasticity or structure.',
    'Thinner or weaker matrix over time.',
    'More matrix is being deposited, as in growth or wound repair.',
    'Heavy matrix deposition — sustained high output is a hallmark of fibrosis (scarring).'],
  immune: [
    'This immune component is scarce, weakening recognition or clearance of pathogens and damaged cells.',
    'A somewhat weaker immune response.',
    'Immune machinery is engaged.',
    'Strong immune activation, as in an active immune or inflammatory response.'],
  rna: [
    'Processing of the RNAs it handles — splicing, transport, stability or translation — is impaired, which can change the final products of many genes at once.',
    'Subtle changes in how its target RNAs are processed.',
    'More RNA-processing capacity.',
    'Strong overexpression can shift splicing or RNA stability of many target genes.'],
  structural: [
    'The structure it helps build becomes weaker or disorganised, affecting cell shape, movement, division or contraction.',
    'A somewhat weaker structure.',
    'More of this structural component — cells may be remodelling their architecture.',
    'Strong structural build-up or remodelling.'],
  adhesion: [
    'Cells hold on to each other or their surroundings less firmly; barriers can leak and loose cells migrate more easily.',
    'Somewhat looser adhesion.',
    'Cells attach more strongly.',
    'Strong adhesion — tissue may stiffen, or immune cells may stick more readily.'],
  olfactory: [
    'Smell receptors are made almost only in nasal sensory neurons; outside the nose levels are usually near zero, so a drop has little functional meaning.',
    'Little expected consequence outside the nose.',
    'Some olfactory receptors are expressed at low levels in other tissues (e.g. sperm, gut, muscle), where their roles are still being explored.',
    'A strong rise outside the nose is unusual; ectopic olfactory receptors are being studied in cancers and metabolism.'],
  protein: [
    'With about one-sixteenth of the usual $S, the job described above is likely to be strongly weakened in these cells.',
    'Partial loss; many proteins have spare capacity, so effects may only show under stress.',
    'The cell is leaning harder on this function.',
    'A strong, specific signal that this activity is being driven hard — or that the cell type making it is expanding.'],
  unknown: [
    'This protein’s function hasn’t been characterised yet, so there’s no established consequence for losing it.',
    'No established consequence — function not yet characterised.',
    'No established consequence — function not yet characterised.',
    'A large change flags this gene as one to watch, but its role is still unknown.'],
  nodata: [
    'This protein-coding gene has no reviewed functional description yet, so consequences can’t be stated with confidence.',
    'No established consequence.',
    'No established consequence.',
    'A large change flags this gene as one to watch, but its role is still unclear.'],
};

const CLASS_LABEL = {
  enzyme: 'Enzyme', oxphos: 'Respiratory-chain subunit', ribo: 'Ribosomal protein', histone: 'Histone', epigenetic: 'Chromatin & epigenetic regulator',
  tf: 'Transcription factor', signal: 'Hormone, cytokine or growth factor', channel: 'Ion channel', transporter: 'Membrane transporter', receptor: 'Receptor',
  kinase: 'Protein kinase', phosphatase: 'Protein phosphatase', dnarepair: 'DNA repair', proteostasis: 'Protein quality control', ecm: 'Extracellular matrix',
  immune: 'Immune protein', rna: 'RNA-processing protein', structural: 'Structural protein', adhesion: 'Cell adhesion', olfactory: 'Olfactory receptor',
  protein: 'Protein', unknown: 'Uncharacterised protein', nodata: 'Protein-coding gene',
};

function pcCard(g, r) {
  const S = g[0], k = r.k === 'ribo' && r.l && r.l[0] === 'mito_mx' ? 'ribo_mt' : r.k;
  const T = PC[k] || PC.protein;
  const P = r.pw ? `, slowing ${r.pw}` : '', Q = r.pw ? ` for ${r.pw}` : '';
  const fill = (t) => t.replace('$S', S).replace('$P', P).replace('$Q', Q);
  const lv = T.map(fill);
  if (r.d && r.d.length) lv[0] += ` Inherited variants in ${S} cause disease (${r.d[0].replace(/,\s*$/, '')}${r.d.length > 1 ? ', among others' : ''}) — a pointer to how much this gene matters.`;
  const facts = [];
  if (r.n) facts.push(['Protein', r.n]);
  if (CLASS_LABEL[k] || CLASS_LABEL[r.k]) facts.push(['Molecule type', CLASS_LABEL[r.k]]);
  if (r.rx) facts.push(['Reaction', r.rx]);
  if (r.pw) facts.push(['Pathway', r.pw]);
  if (r.fam) facts.push(['Family', r.fam]);
  const nm = r.n || g[8] || S;
  const summary = r.s || (k === 'unknown' || k === 'nodata'
    ? `${nm}. No functional description is available yet.`
    : `${nm}. UniProt has no detailed function text for this protein yet; the notes below follow from its molecule type (${(CLASS_LABEL[r.k] || 'protein').toLowerCase()}).`);
  return { summary, levels: lv, facts, source: r.u ? `Function text: UniProtKB ${r.u} (CC BY 4.0)` : '', kindLabel: CLASS_LABEL[r.k] || 'Protein' };
}

// ───────── long non-coding RNA ─────────
function lncCard(g, r) {
  const S = g[0], rel = r.k.slice(4), pa = r.pa, pn = r.pn ? ` (${r.pn})` : '';
  const nb = (r.nb || []).map(([s, d]) => `${s} (${kb(d)} away)`);
  let summary, lv, lead;
  const generic = 'Most lncRNAs are made at low levels and work close to home — adjusting nearby genes, shaping chromatin, or acting as decoys and scaffolds for proteins.';
  if (rel === 'antisense' || rel === 'overlapping') {
    summary = `A long non-coding RNA made from the opposite DNA strand of ${pa}${pn}. Antisense RNAs often fine-tune the gene they overlap — interfering with its transcription, remodelling chromatin at the shared locus, or pairing with its mRNA.`;
    lead = pa;
  } else if (rel === 'divergent') {
    summary = `A divergent transcript: it starts next to ${pa}${pn} and runs in the opposite direction, sharing its promoter region. Divergent pairs are often switched on together and can help regulate each other.`;
    lead = pa;
  } else if (rel === 'intronic') {
    summary = `A long non-coding RNA made from inside an intron of ${pa}${pn}. Intronic lncRNAs can influence their host gene’s transcription or splicing.`;
    lead = pa;
  } else if (rel === 'snohost' || rel === 'mirhost') {
    const kids = r.kids && r.kids.length ? list(r.kids) : (rel === 'snohost' ? 'several snoRNAs' : 'microRNAs');
    summary = `A host gene: its introns carry ${kids}. Often the host’s main job is to produce these small RNAs, which are cut out during splicing${rel === 'snohost' ? ', while the spliced host RNA itself is quickly degraded' : ''}.`;
    lv = [`Less host transcript usually means less of the small RNAs processed from it: ${kids}.`,
      `Somewhat less output of ${kids}.`,
      `More host transcription, and so more ${kids}.`,
      `Strong host transcription — expect more of ${kids}. ${rel === 'snohost' ? 'snoRNA host genes rise with ribosome production in growing cells.' : ''}`.trim()];
    return { summary, levels: lv, facts: [['RNA type', 'Long non-coding RNA (host gene)']], kindLabel: 'lncRNA host gene' };
  } else if (rel === 'intergenic') {
    summary = `A long intergenic non-coding RNA (lincRNA), made from DNA between protein-coding genes.${nb.length ? ` Nearest protein-coding neighbours: ${list(nb)}.` : ''} ${generic}`;
    lead = (r.nb || []).map((x) => x[0]).join(' or ');
  } else {
    summary = `A long non-coding RNA known ${/^ENSG/.test(S) ? 'so far only from its transcript. It has no official name yet, so it goes by its Ensembl number' : /\.\d+$/.test(S) ? 'mainly from its transcript; its name comes from the genomic clone it was first mapped to' : 'mainly from its transcript'}.${nb.length ? ` Nearest protein-coding neighbours: ${list(nb)}.` : ''} ${generic}`;
    lead = (r.nb || []).map((x) => x[0]).join(' or ');
  }
  const pgNote = PG_NOTES[(r.pg || '').replace('~', '')] || PG_NOTES[S] || null;
  if (r.pg) summary += ` ${r.pg[0] === '~' ? `Part of it is the pseudogene ${r.pg.slice(1)}` : `It is transcribed from the pseudogene ${r.pg}`}: an old copy of a gene that no longer makes the original protein. ${S === 'PTENP1' ? 'It is the best-known regulatory pseudogene: its RNA can take up microRNAs that would otherwise switch off PTEN, and so raises PTEN in cells (Poliseno et al., Nature 2010).' : pgNote ? 'What its RNA does has been studied, see below.' : 'The RNA of some such copies regulates the working gene, for example by taking up the same microRNAs. Whether this one does is not covered here; the PubMed link below lists its studies.'}`;
  const L = lead || 'its neighbouring genes';
  lv = [
    `A strong loss, but no consequence has been established for this lncRNA. The best lead is ${L}: lncRNAs often act on the genes right next to them.`,
    `A mild loss; for a lncRNA without known function this is hard to interpret on its own.`,
    `A mild gain. Worth comparing with ${L} in the same sample.`,
    `A strong gain. Unexplained lncRNA spikes are common in stressed or rapidly dividing cells; check ${L} first.`];
  const facts = [['RNA type', rel === 'antisense' ? 'Antisense lncRNA' : rel === 'divergent' ? 'Divergent lncRNA' : rel === 'intronic' ? 'Intronic lncRNA' : rel === 'intergenic' ? 'Intergenic lncRNA (lincRNA)' : 'Long non-coding RNA']];
  if (pa) facts.push(['Partner gene', pa + pn]);
  if (r.pg) facts.push([r.pg[0] === '~' ? 'Overlaps' : 'Transcribed from', `${r.pg.replace('~', '')} (pseudogene)`]);
  return { summary, levels: lv, facts, kindLabel: facts[0][1], uncharacterised: true, study: S === 'PTENP1' ? null : pgNote };
}

// ───────── microRNA ─────────
function mirCard(g, r) {
  const fm = r.fm || g[0];
  let summary = `A microRNA gene. Its short (~22-nucleotide) product, ${fm}, guides the RISC complex to matching mRNAs and dampens their translation or speeds their decay. One miRNA can tune hundreds of targets.`;
  if (r.ho) summary += ` It sits inside ${r.ho}${r.hon ? ` (${r.hon})` : ''}${r.hos === 'same' ? ' on the same strand, so it is often made alongside that gene' : ', on the opposite strand'}.`;
  if (r.cl && r.cl.length) summary += ` It is clustered with ${list(r.cl)}; clustered miRNAs are usually transcribed together.`;
  const num = +(g[0].match(/^MIR(\d+)/) || [0, 0])[1];
  const weak = num >= 3000;
  if (weak) summary += ' Like many recently catalogued miRNAs, it has little functional validation so far.';
  const lv = [
    `Very little ${fm}: its target mRNAs are released from repression and their proteins rise. Which targets matter depends on the tissue.`,
    `Targets are partly released — miRNA effects are modest per target but spread across many genes.`,
    `More ${fm} means tighter repression of its targets.`,
    `Strong overexpression firmly silences its targets. ${weak ? '' : 'Very high levels of particular miRNAs are used as disease markers, for example in cancer.'}`.trim()];
  const facts = [['RNA type', 'microRNA'], ['Mature product', fm]];
  if (r.ho) facts.push(['Host gene', r.ho]);
  return { summary, levels: lv, facts, kindLabel: 'microRNA' };
}

// ───────── regulatory pseudogenes ─────────
function pseudoCard(g, r) {
  const S = g[0], pa = r.par, pn = r.parn ? ` (${r.parn})` : '', how = /^unproc|transcribed_unproc/.test(g[7]) ? 'a duplicated copy' : g[7] === 'rRNA_pseudogene' ? 'an old copy of a ribosomal RNA gene' : 'a copy made from its spliced RNA and pasted back into the genome';
  const summary = `A pseudogene: ${g[7] === 'rRNA_pseudogene' ? how : `${how}${pa ? ` of ${pa}${pn}` : ''}`}, which has lost the original’s job. It is shown because a published study reports a job of its own. ${r.say}`;
  const L = pa || 'the genes it regulates';
  return { summary, levels: [
    `The effect described above would weaken. Compare with ${L} in the same sample.`, 'A mild loss, hard to interpret on its own.', `A mild gain. Compare with ${L} in the same sample.`,
    `The effect described above would strengthen. Short RNA-seq reads can be assigned to the pseudogene when they come from ${pa || 'its parent gene'}, so check that first.`],
    facts: [['Gene type', 'Pseudogene with a reported regulatory role']].concat(pa ? [['Parent gene', pa + pn]] : [], r.ho ? [['Lies inside', r.ho]] : []), kindLabel: g[7] === 'rRNA_pseudogene' ? '5S rRNA copy' : /unproc/.test(g[7]) ? 'Duplicated copy' : 'Copy of a spliced RNA', source: `Role: one published study, PubMed ${r.pm}. Most such studies used cancer cells grown in culture.` };
}

// ───────── small RNAs ─────────
const SN = { 1: 'U1, which finds the start of an intron (the 5′ splice site)', 2: 'U2, which binds the branch point inside the intron', 4: 'U4, which keeps U6 folded and inactive until the spliceosome is ready', 5: 'U5, which holds the two exons together while they are joined', 6: 'U6, part of the catalytic centre of the spliceosome', 11: 'U11, which finds the start of the rare minor-class introns', 12: 'U12, which binds the branch point of the rare minor-class introns', '4ATAC': 'U4atac, the partner of U6atac in the minor spliceosome', '6ATAC': 'U6atac, part of the catalytic centre of the minor spliceosome' };
function smallCard(g, r) {
  const S = g[0];
  const host = r.ho ? ` It is encoded in an intron of ${r.ho} and released when that gene’s RNA is spliced.` : '';
  const sn = SN[r.un] || 'a variant of these RNAs';
  const T = {
    snrna: r.un === '7sk' ? ['The 7SK RNA. It holds the enzyme P-TEFb inactive until a gene needs it, and so controls how readily RNA polymerase II moves on from the start of genes.', [
      'P-TEFb is released more freely, so paused polymerases are let go at many genes.', 'A mild shift towards release of paused polymerases.', 'More P-TEFb is held back.', 'Strong overexpression; its effect on the cell is not well established.'], 'Small nuclear RNA (7SK)']
      : r.un === 'u7' ? ['The U7 small nuclear RNA. It guides the cut that finishes the ends of histone mRNAs, which have no poly(A) tail.', [
        'Histone mRNAs are finished less well, which slows the making of histones when DNA is copied.', 'A mild reduction.', 'More capacity to finish histone mRNAs, as in dividing cells.', 'Strong overexpression; no established consequence.'], 'Small nuclear RNA (U7)']
      : [`A small nuclear RNA of the spliceosome, the machine that cuts introns out of new RNA: ${sn}.${/^RNVU1/.test(S) ? ' This is one of the variant U1 genes, which differ from the main ones by a few letters.' : ''}${S === 'RNU4-2' ? ' New mutations in a short stretch of RNU4-2 cause ReNU syndrome, one of the more common single-gene causes of developmental delay.' : ''}`, [
        'With less of this RNA fewer spliceosomes can form, and introns are left in or exons skipped in many genes. Most cells have several gene copies for the main ones.', 'A mild reduction; other gene copies usually make up for it.', 'More splicing capacity, as in growing cells.', 'Strong overexpression. Many RNA-seq methods lose or miscount RNAs this short, so check the library type first.'], 'Small nuclear RNA'],
    yrna: ['A Y RNA, a short RNA that binds the protein Ro60 (RO60). It helps with the quality control of other small RNAs, and Y RNAs are needed to start copying DNA.', [
      'Less quality control of small RNAs; the consequences are not well established.', 'No established consequence.', 'More Y RNA; levels rise in several tumours.', 'Strong overexpression; fragments of Y RNAs also appear in stressed cells.'], 'Y RNA'],
    '7sl': ['The 7SL RNA, the backbone of the signal recognition particle. The particle catches proteins meant for export or for a membrane while they are still being made, and docks their ribosome on the endoplasmic reticulum.', [
      'Fewer signal recognition particles: secreted and membrane proteins are made less well.', 'A mild reduction; three gene copies share the work.', 'More capacity for secreted and membrane proteins.', 'Strong overexpression, reported in many tumours. Alu repeats, of which there are over a million, descend from this gene, so check that reads map to it alone.'], '7SL RNA'],
    nron: ['NRON, a non-coding RNA that holds the transcription factor NFAT in the cytoplasm as part of a larger complex.', [
      'NFAT can enter the nucleus more easily and switch on its target genes.', 'A mild shift in the same direction.', 'NFAT is held back more.', 'Strong overexpression: NFAT signalling is damped.'], 'Non-coding RNA'],
    srna: ['A short non-coding RNA found by its transcript. Its job is not known.', ['No established consequence.', 'No established consequence.', 'No established consequence.', 'A large change flags it as one to watch, but its role is unknown.'], 'Small RNA'],
    sno_cd: ['A C/D-box small nucleolar RNA (snoRNA). It guides an enzyme to add 2′-O-methyl groups to specific nucleotides of ribosomal or small nuclear RNA, fine-tuning how ribosomes work.' + host, [
      'The RNA site it guides is left unmodified in more ribosomes; ribosomes still form but can translate some mRNAs differently.',
      'Slightly fewer ribosomes carry this modification.',
      'More of this guide RNA, typically as ribosome production rises.',
      'Strong overexpression; some snoRNAs also have unconventional roles, and snoRNA spikes are reported in cancers.'], 'C/D-box snoRNA'],
    sno_haca: ['An H/ACA-box small nucleolar RNA (snoRNA). It guides an enzyme to convert specific uridines in ribosomal RNA into pseudouridine, helping ribosomes fold and work accurately.' + host, [
      'The site it guides loses pseudouridylation in more ribosomes, subtly changing translation.',
      'Slightly fewer ribosomes carry this modification.',
      'More of this guide RNA, typically as ribosome production rises.',
      'Strong overexpression — snoRNA levels track ribosome production and are raised in many tumours.'], 'H/ACA-box snoRNA'],
    sno_other: ['A small nucleolar RNA (snoRNA) that helps process or modify ribosomal RNA in the nucleolus.' + host, [
      'Ribosomal RNA processing or modification at its site is reduced.', 'A mild reduction.', 'More of this snoRNA as ribosome production rises.', 'Strong overexpression, typical of fast-growing cells.'], 'snoRNA'],
    scarna: ['A small Cajal body RNA. It guides chemical modification of the small nuclear RNAs that make up the spliceosome.' + host, [
      'Spliceosomal RNAs carry fewer modifications, which can reduce splicing efficiency.', 'A mild reduction.', 'More modification capacity for splicing RNAs.', 'Strong overexpression.'], 'scaRNA'],
    rrna: ['A ribosomal RNA — the structural and catalytic core of the ribosome, which makes every protein in the cell.', [
      'Ribosome assembly is limited and protein-making capacity falls.', 'Somewhat less ribosome production.', 'More ribosome production, as in growing cells.', 'Strong ribosome biogenesis, typical of rapid growth.'], 'Ribosomal RNA'],
    mt_trna: [`A mitochondrial transfer RNA carrying ${AA[(S.match(/^MT-T([A-Z])/) || [])[1]] || 'an amino acid'}. It is one of 22 tRNAs encoded in mtDNA, needed to make the 13 respiratory-chain proteins encoded there.`, [
      `Mitochondrial ribosomes stall at ${AA[(S.match(/^MT-T([A-Z])/) || [])[1]] || 'its'} codons: respiratory complexes I, III, IV and V lose subunits and energy production falls. Variants in mitochondrial tRNAs cause mitochondrial diseases such as MELAS and MERRF.`,
      'A mild shortfall in mitochondrial translation.', 'More mitochondrial transcription — usually more mitochondria or more mtDNA.', 'Strong mtDNA transcription, typical of high oxidative demand or mitochondrial biogenesis.'], 'Mitochondrial tRNA'],
    mt_rrna: ['A ribosomal RNA of mitochondrial ribosomes, encoded in mtDNA.', [
      'Mitochondrial ribosomes can’t assemble, so mtDNA-encoded respiratory proteins aren’t made.', 'Lower mitochondrial translation capacity.', 'More mitochondrial ribosome production.', 'Strong mitochondrial ribosome output, often with mitochondrial biogenesis.'], 'Mitochondrial rRNA'],
    vault: ['A vault RNA, part of vault particles — large barrel-shaped complexes in the cytoplasm whose function is still debated (roles in drug resistance, autophagy and immunity have been proposed).', [
      'Fewer vault RNAs; consequences are not well established.', 'No established consequence.', 'More vault RNA; levels rise in some drug-resistant cancer cells.', 'Strong overexpression; reported to regulate autophagy in some cell types.'], 'Vault RNA'],
    ribozyme: ['A catalytic RNA (ribozyme) that processes other RNAs.', [
      'RNA processing by this ribozyme is reduced.', 'A mild reduction.', 'More processing capacity.', 'Strong overexpression.'], 'Ribozyme'],
  }[r.k] || ['A small non-coding RNA.', ['Reduced.', 'Mildly reduced.', 'Mildly raised.', 'Strongly raised.'], 'Small RNA'];
  return { summary: T[0], levels: T[1], facts: [['RNA type', T[2]]].concat(r.ho ? [['Host gene', r.ho]] : []), kindLabel: T[2] };
}

// ───────── immune receptor segments ─────────
function igCard(g, r) {
  const chain = CHAIN[r.ch] || 'immune receptor';
  const seg = SEG[r.seg] || 'gene';
  const isT = r.ch.startsWith('TR');
  const cell = isT ? 'T cells' : 'B cells';
  let summary, lv;
  if (r.seg === 'C') {
    const cls = { IGHM: 'IgM', IGHD: 'IgD', IGHG1: 'IgG1', IGHG2: 'IgG2', IGHG3: 'IgG3', IGHG4: 'IgG4', IGHA1: 'IgA1', IGHA2: 'IgA2', IGHE: 'IgE' }[g[0]];
    summary = `A ${seg} segment of the ${chain}. The constant region decides what an ${isT ? 'immune receptor' : 'antibody'} does once it binds its target${cls ? ` — this one makes ${cls}` : ''}.`;
    lv = [`Few ${cell} in the sample are using this constant region${cls ? ` — little ${cls} is being made` : ''}, or immune cells are scarce.`,
      `Fewer ${cell} using this segment.`,
      `More ${cls || 'of this class'} being made — ${isT ? 'T cells expanding' : 'B cells switching to this class'}.`,
      `Strong output of ${cls || 'this class'} — plasma cells actively producing it, as in an ongoing immune response${cls === 'IgE' ? ' or allergy' : ''}.`];
  } else {
    summary = `A ${seg} gene segment of the ${chain}. In developing ${cell}, DNA recombination (V(D)J recombination) stitches together one V, ${r.ch === 'IGH' || r.ch === 'TRB' || r.ch === 'TRD' ? 'one D and ' : 'and '}one J segment to build a unique receptor — the source of the immune system’s diversity.`;
    lv = [`Few ${cell} here have built their receptor from this segment, or immune cells are scarce.`,
      `Fewer ${cell} using this segment.`,
      `More ${cell} using this segment — possibly an expanding family (clone) responding to a target.`,
      `A dominant clone using this segment: strong expansion of one ${isT ? 'T' : 'B'}-cell family, as in a vigorous immune response — or a clonal disorder.`];
  }
  return { summary, levels: lv, facts: [['Segment', seg], ['Chain', chain]], kindLabel: 'Immune receptor segment' };
}

export const BASELINE = 'The reference level that the other stops are compared against.';

export function composeCard(g, r) {
  r = r || {};
  let c;
  const grp = g[6];
  if (grp === 'pc') c = pcCard(g, r);
  else if (grp === 'lnc') c = lncCard(g, r);
  else if (grp === 'mir') c = mirCard(g, r);
  else if (grp === 'sno') c = smallCard(g, r);
  else if (grp === 'pse') c = pseudoCard(g, r);
  else c = igCard(g, r);
  if (r.cur) {
    const cu = r.cur;
    if (cu.sum) { c.autoSummary = c.summary; c.summary = cu.sum; }
    if (cu.lv) c.levels = [cu.lv['-4'], cu.lv['-2'], cu.lv['2'], cu.lv['4']].map((t, i) => t || c.levels[i]);
    if (cu.kind) { c.kindLabel = cu.kind; c.facts = (c.facts || []).map(([k, v]) => k === 'Molecule type' ? [k, cu.kind] : [k, v]); }
    c.curated = true; c.uncharacterised = false;
  }
  c.regions = (r.l && r.l.length ? r.l : ['cyto']).filter((x) => REGION_LABEL[x]);
  c.where = c.regions.map((x) => REGION_LABEL[x]);
  // where the place in the cell is an assumption, the card says so
  c.whereNote = c.curated ? '' : grp !== 'pc' ? 'The usual place for this kind of RNA or segment. It has not been measured for this one here.' : !r.u ? 'No UniProt entry is matched to this gene yet, so the cytoplasm is only a placeholder.' : '';
  c.levels5 = [c.levels[0], c.levels[1], (r.cur && r.cur.b) || BASELINE, c.levels[2], c.levels[3]];
  return c;
}
