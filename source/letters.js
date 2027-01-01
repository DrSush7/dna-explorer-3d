// The letters of every gene from its first to its last drawn exon, all introns included: 1.88 billion letters of hg38. The files are assets of
// the artifact (/_blob/<id>), about 7.5 million letters each (2.5 MB), by place in the genome, so overlapping genes share them; none crosses a chromosome.
// Written by gencode/by_place.py: runs = first position and length of each stretch, one after the other; n = the same for letters the genome doesn't know;
// two = the letters of all runs joined, 2 bits each (A 0, C 1, G 2, T 3, first letter in the high bits), as base64.
// The ends of every intron come with the page (intr/, piecedata.js) and show at once; the middles come from here a moment later.
// one line per chromosome (1–22, X, Y, MT): first position of each file in base 36, and the id of its asset
import { blob as blobOf, bytes } from './blob.js';
const LETTERS = [
  'b44.835e9f8d09420e481bed38dfd5d3f280 6aogs.b66dc5015863b7d085bf1d4cd5416d1a d7r2q.b4c3d4fd7fae6fb80b23055b076d7962 jwft1.b12e9a40ff29f85be1e9c1d5c607ef23 q2b7q.f5e8e71aa335f1499d90004beddb5e10 vly1e.e465bc29ef2b8d8f27496e1c9efe9be6 11nbdj.102a03877b5ab1c93bd06c6d767784cc 177f1y.8c25b8453c2f12cad6fdde5c3c1fbc20 1ejab8.cfe0f0027f891433f531995ced55f19a 1kgzqw.41d80f2345fac3d1a20900de2055c6f6 1smysd.f0a3776e41f5567ab2156ec2348e7044 1zfcvg.f5d17138b61da8a83433373cc7459ad7 2i7hb4.0a83cc99e77ead820ade5f50a2a46ef9 2p7knv.5cb8ba08dd0f4e21855598bd78196337 2vob5d.623916426a9b0105d98c27257fa4708e 310nr2.d0421ab8dc7bca37981caea8638cc971 37yymg.e5693456a20888432ecfbb7cdbc7ac4d 3esypf.55ff98c80e9d214e6af3b0e4dc6f61c5 3kx4xb.73588b662960d1eddcadcc2909c95e50 3s03kz.740eb7c52f4e7ebc3b63c31e7ec523ec 3ydvbb.5d1cdab8cd0b29b076b089843e4ce609',
  'lq6.284df053c16ab5d5e6b843a79214fcfc 7697v.2b15586845820356e53ecc9004f4fa96 dsme8.ebe8a99d567716500459e67bd7d4d8b6 jaa8b.b0f6e2d7df87bbe4931583d031b1562b pjnig.d0161440bc03f9bec0c5c168ce47b936 uqjxj.9a3022c2bc9546c55989237ffd6b1387 112d82.2105ed2cc9ca5c8ad51d18f4d59cb5a1 173k9e.a0ced158038a6523eaa0f4e57fdfbf9c 1e5ocy.6bbe0c62358577fb4f83c8a065586934 1nhrf6.4406fd08bcf5d057e67ee676295186f4 1u02z3.66c8a728419a3ae35d9d29fd160a06cc 20qs7k.46b4efe5a3c1050c3015f93a4c580466 28f2xr.140647fe30d1e7c87c4e9d80a7a5c9ea 2eqeyp.bf0349201bd01035d0bb8839b5c3ecfb 2lsla6.03e53ba6b3f219afebffb98bb1223a39 2rqyqx.a9910e138abd0dc022cff914de05710b 2xelkt.e238999046cbf5dd5b294ec0382591db 33ukc7.41abdb6ed75f6bf87d48ebe7a39cb030 3bbucb.07da171d96378a98f436151d44bdd2fd 3h98j3.f72700fbacaa13042b1e699e024387a3 3mm7r4.3226b0f6f82625f6980ac4147fb65ae9 3tqu1b.804eb7df1dc902824ee8d9d0a263e754',
  '929.e573ee48ece4f5a9dd3e272cdb051eb9 6j5z0.dd9ddb413143be2b0ba0b7748c01863f csnt2.03acfd567982955f44b52fa66f026ac9 kglyz.371e8e773b5f2e980334b5686d986406 r92qi.187804f1d835d5bad0ba4ff564cf9396 ww4hy.d2d46d449784338e1e32fbceb872b1fa 12fufy.1409323eda993e4a09655c7b63609a7a 1a15xg.dbfc1d9bb46f04a08163f75ab16c0c8f 1lt69s.3819051fbd79733a508d7cc026d5ee6d 1sxs6y.a747bfe717a33ba883fc675f00dd1226 1zncyn.b76c80db89e1a92d6aa812292b14f744 253jn7.ee6078b99614e878d6c5db722625b013 2bi1kl.2e3f87e9b3589a11381e17ce43eab8ce 2j10d6.937b811615af7f9f5c747526c6d4e98c 2qobbz.f5f193ba3be6b4102a3cc607523fb29f 2xq54s.ebed9d517d357aa09d099fcaef9f91a7 33rodn.2ea2295ef88d050b428eb50faf4ecf1d',
  'pmu.81b49ffff12b4932b058f539a7e12c08 5vuw7.a476731c589ce890e9f8f7738abdd9ea cge1t.e51ae860b8d868b8eb3212d64702304c l3unu.691e146b4570fc8139d402e0bc946fcf s86ns.d0f82ee85fd0daf4d0a365318f6c73ef 10ze0u.b88a5609b3eb5d3ef0ad367f2c082568 19pdnl.b822a1cf89a39f666c77c384c7862862 1gbqj0.8dcddcf124a663178b7ee5e54b9949f7 1m9dce.9a33895b575cb47cf811356fa190c056 1swcc9.a8dd382b012c6e8c3b971e914bf67dc1 1zjzfu.b64e0b46150e820100af7205917cc5ca 276fh8.cf323e3d94861d2ea057b3ffd5584dbe 2dvf5k.d522c806c668539e296a77f4bbe77b37 2jffd2.2704e5b02ebf34913129f00f3c6cd615 2qvtmm.8d126b47eac5ed1307726a7145bc0379 2xpbvt.3d57dfde23429242b38458d43ee9eb3f',
  'jf3.063aabb236a2d0e016fe7ec2527cb4e5 7f163.ec875a342ef3c92365f89704a830d4cf f19fu.4b2f56c6057431b62bdc69da94c01c3b mp29z.979d51913509cc774fdbf467535a57b5 xdnto.caabeae27546f5e9f38afa796a97412f 147s8t.4b27421dfe6848941ed1af43e9981c1d 1a97wx.88f8c28b4aa596feb86b8bff71bf5b67 1h4xtz.cfbff9a7eaf05bbfb0421b93d3d9a024 1muxaj.b4e51bed152d3a72b9dccda1a3c97a81 1v4gg3.8f312da146fc72c56d3876be616d4321 22trfk.1ee1b6a9800f1335913a3d9bd4feecf8 28yr3b.41b454649aa5ff8f3fa5724524a8a8dd 2fddlw.145db2df7c3497615c82a50b03d10051 2megz0.8bc71d5806a8bd782261df0423e95666 2t5nvz.3508d74295c4f28f361fd888e2d3a9a8',
  '2bsp.9202fde118e90869c639f3c97219694f 67dmb.1cbd1e09614bd4196b8858055a71db22 cgzrs.72d6b110e4a5c7f41c2f1fee72b2e1be ja5hm.fd1c22626b75de36b5824b2b00ec0100 pk0g2.a1238fa1c01e32acaea28d2b14f0565c x0xyi.f2de195c2c026cc97ce132cc0c05f6a4 15m0fh.bbefdad3e6a8ad88d0c76d36aefe3e49 1bp2w1.96695fc453c04d0e16dfa4e9b8a66013 1jj8gq.a0d443a3144018fede56e24b7bee9228 1rhw4g.b5e427a5f7f4dd311c9a5c35398844fb 1yafe1.ba7d17b388681864b71ca536e70e0b74 24k0nf.77fab7e64f00dc9607abda4ac40e8633 2awdxl.724e3ae2f5db394dd246c45d590c3b8a 2h710l.0e08e5607fc4d0025bd2e861b8a1a06c 2njosc.3a2e84b2294d1e43d596af57c24fa90f',
  '9sw.c35f97d57f65cf4f59829b31c8174f55 63b2d.ec0ee4fe2acb65f467e450533c03d6c4 cm9ae.c831e64682b3818e54af21565b9ac997 j01zf.140060751b380b311c8e9da6b2832a89 owts8.e6277dd0b12e478785a6c9fcfa35d57d wpjc4.710c195a95165f9c66722a9a1d984914 179ltm.f74e52b469c5df23196c26e6bfb3ea96 1dgznj.97daa37fc4dc355705317234b5a4d384 1k38xg.69234221e7d2a2235f9d34f7352b9030 1q97ej.ab3d777871c5178f6596d0de092903c2 1wqx19.c1150d0651351a0a7c245691d8ddf70f 23wf9y.4fc943d87b977125bebe4f5f61234b26 29r5qh.3d6529d4f2b961639ff8713f29ea763f 2g8t5z.6fdd191551c9e525d47e5e36182193d2',
  '1iu4.77962a98a95d83c536e94d09faecd3b7 6918k.5616496798e6d6becea9a5ca30ee3a84 d744s.bd32fdf227db63762c73bc24e434dce1 kcsdh.211ff09fde274960cab11fb4610c9c8b t4pp2.8c80836aa0a3c88be9f5e29c54b2647a 10walv.5b3db3570a6792967413b7e230160b3c 1723a0.bc7e30267fd280e7872a4dd360aace13 1env9y.2015bca017a9143c87164dd7051f69a1 1lkwbe.ce736671b4cb02ad49fbb7acdd4e9d9e 1s93a3.8e688add96aba738d878fe4ec11d1dea 20c57h.7288876806b1106026ae2145c10e0f23 26md4a.f158f61a38aea8c7f14daef18555a415',
  '8ha.e4673f15023487aaf5b8df9d17b9310c 66dfh.e8b35594d55487b1459e118c2ef77639 cfw9d.e767d6e0fbeb01f6d84a7f151d075b82 jzieo.c5343aaa0dd0a9f88f45430523a600e5 10uo16.34c3a10e918b4af1c6c73379b21e0944 183ojl.3431752205193c4cf2343e452f04eac0 1f81r6.dbf67f8220aa0a9a7febdfb196174d48 1llcv6.e941ab50b5715267ad5b022b3c789dd1 1ryw1y.84d01ed15d0c4e01b43bb7f920ea49eb 1ydm8s.0584553a0483cffda30d1dabcaf6045d 249xub.6c843898e74c9f049e099fd9784eb862',
  '8dc.848f1c7b9f19dc4fae91e18bdac36b07 67cxv.ebb413c8617a6c688fbd31d6a493b82c bwgj6.af8f78a3dfc40aca0a3cb62e827ff433 ik2eo.af86435af516b0d88e87e145b212bb66 rkji6.d26b97d74f0e1ae1061cccd9e99f4596 yyz7i.0ee9afd286efbfaea30b7044989e5269 14xyv9.88781f1308d540ea0fd53513515afbc0 1ag6vd.202df1e99779d8ad37c6ea070c50ae28 1hi78u.c4a5857b1e235a6c55ce65e9af4c55fa 1n2x95.1a4ff5167ad05c5667bcf89d3bbea830 1twq4r.8a0765d3159e869352eaedc1d9e4f563 20hgwi.99276aa17f181736ac902a6555429e09',
  '2f5z.b48be1b22e6d03b1482079d6912ba7e3 62cw2.ff70af1b80e0495ea3fc6b9f273206cc cf1pa.591d4ee0b9c4e6cccb0a98abde6fcf39 j48jq.b02f966cf45181f9091f2362196ea302 pw0x0.d4e6d358e8f16bb9ca0945d871f536bd 10l7sm.9791d919f84f9ac90d5f3a86f0f37501 16tw3x.e82875a70effa69b1f289b4d537fe7eb 1d45ab.aeeecba784df06d237e721e991a231b1 1iykoz.eeb60100adcb90f7941deff1187d4c37 1pvvot.ce9834cad8b90c83c556ae4e4f7bd44c 1wphm1.dbc4b3f945cfa5034b0da48fef34dd08 22ofdd.e710d7bfe9e0a14479e479d1a028ebd4',
  'b5z.3e76e13abf62bc9a770014ec8bb92a9e 5gnq2.984c7c11b90bce16cbd9497070f69522 ckcd9.42220c680382495cd6197a171f34877a j8yhp.780d24f899020245bfe09a482803ee6c s1vt5.bfda16c6f4a3e167e5134b243a45d312 yfbwg.93363648652f5978fa3dc2ae4a78a7ca 15kequ.5000059b5fdd15b0a55059c67592c1bf 1byj6h.705e39d68754d6b12185f0491480c066 1jkpnz.0467357941eba8c2ed397e0706c23d85 1pbzub.e866a79384103b76efaffbbbf1726067 1vdb6d.6b79c0ffc02e6a04c29bc44637b40492 21f99x.b268b48636ce242028052a8544003a9b',
  'ath58.66e9a6e855bb9f3e747ccbfba6a0902c hebsp.6b5174584b1e6335344d3d44ef77cd9d nv2d1.76785e275bffd5839ab49d94e2a603ed tq21i.de6770a85df562721413372d08b2c3a2 11cm6p.92b0f07fc09c8b45591e30fb598c89c0 1aa0ah.a6ca0d26a97b2a5fa8f5df9fe05c3ffb 1j4tz4.4aa2d2c2c1cc2f0a4b3f2a980eb09402 1okxwt.0ebef7215a1a69ca2748c091ac29ae48',
  'aw07j.6f1395947964d67cdae9bea2d4e80789 i7w67.80e9efb3d834e1ca03c7068335d0dbdf nzppd.53f3b479ddca47181f7a0f4e97e0b831 v9be0.443400c2b69f729efc87e022479b90ad 118t9l.c50f188993a3c6808f8c8bf94727ff66 16w1fv.1b13bce9c1cc6b67d9664de0763ad526 1c9ta2.762c146265f9c608ec246fbcfb3f7905 1jtg0w.35bf06188783f12543d2ebaa199630a2',
  'bvpsd.a6f6edc583244e9ef0d9d53d71f83b38 igj6v.87ae7f9fd1aa385b4289aebb6d3fb71d ogw6x.178df8f19d23c3a9d755727c4bde0fb0 ukwuq.82e39c909d6da2110d728de6ef19bd79 10wtmm.7d5f872d4e6b9e2b74fb639c0e65aff2 16q157.e507b360ff3430bd620bffb9514889a8 1d3n4y.5742b6bd09e5d0f9c0e09488fcb6abbe 1iwjce.3fd2ee8df448be9a2000a59d2b0672e2',
  '885.5310b543d3ef23bdc84371d65fdc53b7 6b6km.029aa2f039aee08238b1e1b195e1c255 coekt.cfc88e0271fbd4d25b72caad3ed8a8a7 jur9t.b6b5ab863f2ec1d3b3b43976b156b775 y0qx0.9fff3c3349a2bccd60b6cca7d436d94f 15c3i3.14774ba7cb59488f64dc800961c3fb3a 1bifdp.0f0ad431d2be3ef9be793b4211d938fc',
  '1dgj.050c41f8567a6abdf96afad3dea40e3d 5oqgl.c907af5593bbb3f459614e166abff591 bns5s.6b62988f73a78f6317cf8c2f11805535 k8hwf.75622d4ba18a254e2798f787a3057b7e qhsxi.5e3734dad534ea0e70f9cfc8166fbb2c waktu.afbf14dbee9ad99d3ac33a7a7ea98a95 127uyf.e803bc93a7178ba6a33cf518457e5ecc 1801uc.c1ecec71e4451c39edeada7f185ef560',
  '8my.cd7aec88a6806608f085156678295531 67y2z.c0c7effba64d90c283867e9dd40b3605 g3aeq.128724b256a16f33935bb7ecd4581497 nv89n.4a4ef222a51f23f986953a1d325bdca4 uyw8k.71503cfb0d16ae1563137484a8ecffb8 12axh9.4810685fc25cc71d411a53c2be4352e7',
  '1b13.6abe04aa3a3cffd5c103b2cf2914c04f 6jo5x.553de38aa01f308277ea6f89b4c6cd80 ctz0t.9af775c1521604dfd3ab7c11634fc445 manc9.19875b05c24c8bac645d3d001f00dc1c snklg.322afb8ccf57dbf31923267203fc9822',
  '1vnc.683c640ac8f28598668bf83a0953b7a6 7j4x0.dbb6465f8255bce1e7c34a7355a803db ekljd.5855540ae6e7c023bff4daa885368b1a ng65i.494fd070619f8dd2523ea78eef10dc80 um13n.2668310d52d8830c390ab39a63682e22',
  '345jw.261a9c08a759ee163b2aef7a2322aa46 eia9k.172596d1c2f7b239e9efcaa1f992a6a8 lruvz.cea751a565596f1d3bfaf81b04174d43',
  '69kmx.ebeb941b17d65e70882deb93371cc39f gehax.64b5bc609fb94925804bed985d09e935 mzze2.798441e01d5091864800d1b4709db9b9',
  '5qjh.767da7ae586275bfa0d567c276230c1b 9a8ij.0ddb8c5b99e219f58c72ae94f2e612f3 fthl0.51e343000f4a70ba418053b81fa663e9 mwtp5.ab106ba6a07095e055552871170eaea3 uwacc.f0b6566a3ce2ed5dea145f51b6f27e43 174s5i.0b46e1697d8d429e495d734e2fc96368 1jyzar.5252cc47d566fe93d4b6b789ef8015e8 1tl354.431d798a4973fc0d9e0d2ee46c344c7f 22c7m4.f6e18317165bb383b5d19eac40ce63d9 2b5p9t.d508d4f49d6fbdd4840d5d9584f2785b',
  '5qjh.36046957d31e363d32c26f1ae4321f1a',
  '',
];
// The letters of all other DNA, another 1.06 billion, so that every known letter of GRCh38 can be read. Only for a site of its own (window.DATA_DIR): claude.ai has no
// room for them. Binary files data/<id>.bin written by gencode/rest.py, one line per chromosome as above; UNKNOWN lists the letters that nobody knows yet (N).
const REST = [
  '1.19d665275f4b6a004c186596ccf1963c ferl6.a0e2bb9e987c6219e92d8d914b2bf2ef y9bp6.416853c76742823ba477297c120d5ef6 1dl4uo.8f46911ab8644495d59addaa9477367f 1r7wdl.9f3784038fda72fd030fc4842ae4936b 2297mq.b9258de981bcdc48b99290adbf0cbcd3 2qttfc.db4f9a54e9dc4816903b4177fb18f449 38b1dq.ee131ac6417fe3423405b2d30d01abff 3n6ahg.f4f7cb2923e3e999a399b2f5e0f54888',
  '1.c9e0cc06adeffdba19aabcc8ae5b5c8f cfh1d.609d843ba4c37ce856daaa92e5ba3222 vx220.528833d38a6127b60d44f68d2b42c84e 1cv4vd.e40d018a15225fe27381d9653c4686a6 1lrfk3.38cc1eb2144c131e5696f2635171cca7 203tcn.02340aabf0c3764e0be8b445f3cccde8 2bgwtz.ebcadef0bb3adf26bf3800db6e44bff2 2qoboz.8719175761e708477cb64008e84b9a3f 36yhyx.3a3ea30998957c833f038cc35d9b39e5 3my4dv.c9e09f6f6c2b1c698ce9e95399024d07',
  '1.7640b69380e6c4dc360070e32d2e746b f1klo.a8cd84a7be3e6653b2dc5dc30a7dc22a wzj37.f73749f8da5c90ffa9a5f18f3867e424 1cfsj9.4b458d548c016d73f9e1ed4cc3dfa623 1kcgc1.a4175419d9943521290cec8d50b5e846 1xlomu.48271e554ff7fc925211886899ea6a54 2f14vm.e63f73711c672074a77dadd6c8e09dd7 2rde4q.d6d509f33954678f07362a60dd8a0448',
  '1.ae92a6fc0911eee7d8047fe7cb283bb2 fm2ay.659cc0419cc8844fb81422a793ef5ace pxsnk.b389de4dec11d14cf3717d01bf4d9908 zrxn7.56aecc3377a74fa834633864ae1e0f1a 18zfaa.d850703cafe7b58b69366672c338e038 1oh1lp.b64c3044715edbfcc3c7a84d6a1536bb 22bob9.36e6a45849f74fcf738d7f8514edcbb2 2f2jy5.4e5c7628c0ab86de19bd3b668eeadc49 2t5jx8.ea45ea65bb031dcbc5209b1f22444d62',
  '1.950b1cf323900432f7e57d1253d2853d cm4fq.2abdeca03443818667c4f4b1f588e1ac otvcw.75ecb04a236ddaf7f1d3dd745fa24950 wn5re.e7eb2748e8b8a1314b69ad23026d7d57 1dvaoy.4f09a5041d50f002a582e5a2923f024f 1rg1dr.7795afbb480122d8e610d5efcaabda15 24txth.4b07fc24268db6f0288c4dbac2d0a89c 2lcm3h.67670e530f400ce1a41ad1a2c6c4ccfe',
  '1.695e934f55ff00d8f5936381f892edda gfm5i.9ac98cbc184b8a96d871acb41507c4aa ug4hj.856497ab63fb9b32ad7299b272c5ec5a 16oqeh.0cfb4d52c7d43fc4f11c290c4aed131b 1jypvg.699089d4b1feb038c3be780bc9057d15 1wn3qk.9fa6ad32bf37ab9919b1b00e5b8d76b5 2cd2oy.e7b03d2dbe73a1d60d1889d5a681dfdb',
  '1.d7fbd58c6c2c58a43c11f90e21b8ee0e f248v.1da61726af8692d248452f1177179523 uxedp.bb6c7d6c48a10de6174b658add20c035 114pel.503dd87d532c1fd3c81d53db61631f9b 1ea3s3.afb99966ae03d0bdb947e6d0293d6cf2 1tu6c3.92ada22d9c4b70e9dfeda02844849056 282i4e.df07e0a70330f6aee79e59e644ec353e',
  '1.be74c7fbc91865188b0b85926fae6b07 hfitd.d73458b0e29b629e08d83bbcd98bc8d0 s3ww0.2dfd52a24f54f303d9efae6db83599f2 17l2sz.4595237c989cc5fbc509018fe8f46626 1lwim9.4285f23fe6f334150e715aa0782868fe 1yzz1f.950ae08191ae85e012f4e91fac8b284f',
  '1.8cda25ec031092cb9b0fb2ff4632fe3a fajvt.6fbd1af41115b15743a7572a1d29d920 r34s9.e8ecf8ecff65dbc68d217cb4880e4081 1cpvzw.c336a9e4805ed7e28d2706400a1b942d 1slsii.c8bc4322f0b9808f32abf1a427430600',
  '1.ffe004508804f54e77326e5ba5be1009 fcxmr.251beeeb421524d37912f001348118b3 p405m.1050127bec1d272dabde810da065b5b5 10nc41.36472a1f5be4f2c641ccaf2ad5b5ae95 1gst9v.f128a154f530761d869960d65509145e 1v7iw3.7548f5ae02cbc2aff1e6e3a86bb8188f',
  '1.efe8f9c516aed0a0871886c6b964ae57 eers7.30095f4b29d32a7a46259ac27175737b sy5be.91357f6a411135cc2bb905fa63cf6eea yz6ok.fd2efbfa22e12d0f4f10b7690ad24b67 1fdizt.401f85afe8ddbf911e56a6aa79467057 1rskiq.2a30046ae25cb42f124a2e0bb27a9f52',
  '1.eebd3831b4064b72bbca609318767192 eh79m.c094df211c7d0b7f94c98a97c3730b55 mqid9.b4cc06f7986f297f6d09e449c719766f 10852o.c3e3e0525e49bb243adc0254660c9d14 1dlxps.222019e5a0d11079d08793d2da2aadc7 1r1163.253673506f22d38bf59fffa07c1ca52c',
  '1.ae6c78be8c584675d9fe9b5fa35599b5 ko2j1.c0be7232f3d063eba0249af9f1c5fc11 zb8o0.3198ccf3bbaafce37bc2c76bb0e8b1c4 18iklb.c4cc73d4686a88e12333c11705c92f66 1hjt5b.e5a9850c8470d60888640a73d8452c95',
  '1.8bb7d92717b64bdf952246f2c7f517c3 k83ae.9fe012bafbfb1f4acce9bd4e2b0966b5 ywht3.619cc6d26afd7931b28d3c06f31f4b0b 1fcgex.5cdebb4b0dfc5b2aa8b3d7905d660a63',
  '1.5d948acacc970c5459ab8405724a4e51 mi574.a4212a39baa0540b55fd6a1c6867acc5 15675w.1d98645f2310937a38b1e65e48d4c059',
  '1.41126858681599e7c5e7a32c29d3519b iwyh6.842305ff6afae2355996fef0ddc4e26a zcgj0.b829d4c8f5c725c031dea972162e296b',
  '1.f9ba057a1c40ef65b5a71aefc9e3fa96 ew5ix.ddc857a12649c3cb46942d8a12cd8886 tyxh5.2373dca9b741df1e0a2e80efe7d4fe42',
  '1.b022e4423993957665482f08ea26f1f3 bof13.d1f8a8d464891c97ef6edf621f340ccc nxp8l.124c511b2481451057652f69f9953054 120l45.88cdbeb109f1620c8926a53861a9d550',
  '1.8be00af5754738f628839cdd2a148c7c fy9wm.d41eec01be0817f666c8e5535f0634e8',
  '1.fded1b34c2d1f611e1a9e155120456bb e0or7.b3669b6b59340dc49807617b220732f5 o7r06.3310e28884a39ff2dc3265c0d6590354',
  '1.d29e0ae035dd4d5260a8ace2d21aa537 choc7.48de3e7a979f63af068a4b72e1f4a15b',
  '1.d015d717f4c81310130799c6fb9c06e4 e56zr.627f6b0dadd7b30102e0ae750f9b78be',
  '1.1c457e04fc474e2a2627f34af63b162f 9kceq.e6f8b186a6cd792a9403f285875f91d0 nyc7p.efc58f480ff2497e13786d3f17ba75b5 yaw1f.146e154faba581da267eee434af69175 143dsk.3d320870539d114b82aaad89ffb489f6 1cx9fg.a293fd401b7523f9c226826632932f4b 1jthlj.2962a8d5050eaf6accced79bc06df9e9 1stjq2.0bd2a7cf6aabdab0385d7516626fecf2 22msrf.b6490536a68cc552bdf740617b738266 2bzdni.27119b58f48bf6fef120d2e1ac2f6780',
  '1.6f05824e5e91aa013fbe8edeebbe20cf 8v0qh.f046010a34c226ef0927675bcfe724b9',
  '1.2bf9c6cb8c67606fbf315ae8c5f96ad8',
];
const UNKNOWN = '93a554c70911f0ec11008d2a05d5c839';
export const ALL = !!window.DATA_DIR; // true: every known letter of the genome can be read here
const table = (T) => T.map((s) => (s ? s.split(' ').map((x) => { const [a, id] = x.split('.'); return { from: parseInt(a, 36), id, file: null }; }) : []));
const parts = table(LETTERS), rest = table(ALL ? REST : []).map((L) => { L.forEach((q) => { q.bin = true; }); return L; });
// an opened file: R = [first position, last position, number of the first letter in two], n = the unknown stretches, two = the letters
export function openLetters(J) {
  const s = atob(J.two), two = new Uint8Array(s.length); for (let i = 0; i < two.length; i++) two[i] = s.charCodeAt(i);
  let k = 0; const R = []; for (let i = 0; i < J.runs.length; i += 2) { R.push([J.runs[i], J.runs[i] + J.runs[i + 1] - 1, k]); k += J.runs[i + 1]; } if (two.length !== Math.ceil(k / 4)) throw new Error('letters file damaged'); return { R, n: J.n, two };
}
export function openRest(buf) {
  const d = new DataView(buf); if (buf.byteLength < 12 || d.getUint32(0) !== 0x444e4131) throw new Error('letters file damaged'); const nr = d.getUint32(4, true), nn = d.getUint32(8, true), u = (i) => d.getUint32(12 + i * 4, true), R = [], n = [];
  let k = 0; for (let i = 0; i < nr; i++) { const a = u(i * 2), l = u(i * 2 + 1); R.push([a, a + l - 1, k]); k += l; } for (let i = nr * 2; i < (nr + nn) * 2; i++) n.push(u(i));
  const two = new Uint8Array(buf, 12 + (nr + nn) * 8); if (two.length !== Math.ceil(k / 4)) throw new Error('letters file damaged'); return { R, n, two };
}
const recent = []; // decoded files in memory: the last six
function load(q) {
  const i = recent.indexOf(q); if (i >= 0) recent.splice(i, 1); recent.push(q); while (recent.length > 6) recent.shift().file = null;
  return q.file || (q.file = (q.bin ? bytes(q.id, 'letters').then(openRest) : blobOf(q.id, 'letters').then(openLetters)).catch((e) => { q.file = null; throw e; }));
}
// writes what an opened file holds of a … b (+ strand, 1-based, both included) into q as character codes
function fill(q, f, a, b) {
  const L = [65, 67, 71, 84]; for (const [x, y, k] of f.R) { const u = Math.max(a, x), v = Math.min(b, y); if (v >= u) for (let i = u - a, p = k + u - x, e = v - a; i <= e; i++, p++) q[i] = L[f.two[p >> 2] >> (6 - 2 * (p & 3)) & 3]; }
  for (let k = 0; k < f.n.length; k += 2) { const u = Math.max(a, f.n[k]), v = Math.min(b, f.n[k] + f.n[k + 1] - 1); if (v >= u) q.fill(78, u - a, v - a + 1); }
}
// letters a … b from opened files; throws if a letter is missing
export function cutLetters(F, a, b) { const q = new Uint8Array(b - a + 1); for (const f of F) fill(q, f, a, b); if (q.includes(0)) throw new Error('letters missing'); return q; }
const over = (L, a, b) => L.filter((q, i) => q.from <= b && (i + 1 === L.length || L[i + 1].from > a));
// the same without a complaint: 0 where these files hold no letter. free: the stretch has no gene, so look in the other DNA first
export async function lettersHeld(c, a, b, free = false) {
  const q = new Uint8Array(b - a + 1), S = [parts[c] || [], rest[c] || []]; if (free) S.reverse();
  for (const L of S) { if (!q.includes(0)) break; for (const f of await Promise.all(over(L, a, b).map(load))) fill(q, f, a, b); } return q;
}
export async function lettersOf(c, a, b) { return cutLetters(await Promise.all(over(parts[c] || [], a, b).map(load)), a, b); }
// any stretch of the genome whole, where every letter is here (ALL); throws if one is missing
export async function anyLetters(c, a, b, free) { const q = await lettersHeld(c, a, b, free); if (q.includes(0)) throw new Error('letters missing'); return q; }
// the stretches of a … b that the genome doesn't know: [[first, last], …] with their full length
let unk = null; export function unknownIn(c, a, b) {
  return (unk || (unk = blobOf(UNKNOWN, 'unknown letters').catch((e) => { unk = null; throw e; }))).then((J) => { const N = J.chr[c] || [], o = []; for (let k = 0; k < N.length; k += 2) { const x = N[k], y = x + N[k + 1] - 1; if (y >= a && x <= b) o.push([x, y]); } return o; });
}
// until 28 Dec 2026 visitors could add a chromosome file from UCSC, which stayed in their browser: no longer needed, so the space is given back
try { indexedDB.deleteDatabase('gse-letters'); } catch (e) { /* no storage here */ }
