# DNA Explorer 3D

The human genome in 3D, from chromosomes to single letters: 58,487 genes, their exons and introns, disease mutations, methylation with age, stem cells and tissue, transcription factors, enhancers and telomeres. Search a gene, a region, a band, an rs number or a CpG number, and download what is known there as tables and FASTA.

For research and data visualization, not for diagnosis.

- `index.html`, `app.js`: the page. It needs no server program: any web server that hands out files will do.
- `data/`: the large files (letters of the introns, methylation atlas, transcription factors, enhancers, search tables), by content ID.
- `source/`: the source code, how every data file was made and checked, all data sources and their terms (`source/README.md`).

To try it on your own computer: `python3 -m http.server` in this folder, then open http://localhost:8000.
