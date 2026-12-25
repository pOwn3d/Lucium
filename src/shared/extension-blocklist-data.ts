import type { BlockedExtension } from './extension-blocklist'

/**
 * The extensions Lucium refuses, by identifier. The list travels with the application and changes only with its versions: nothing is fetched, nothing is sent
 * (see `blockedExtension`). An entry is added with a release, from a source that can be named in the changelog, and with the reason that fits: never from
 * memory, which could refuse an honest extension. How to update it: docs/community/release-process.md, step 3.
 */

/**
 * Socket Threat Research, Kush Pandya, 13 April 2026: 108 extensions of one campaign (identity and session theft, backdoor), copied from its indicators of
 * compromise on 24 December 2026.
 * https://socket.dev/blog/108-chrome-ext-linked-to-data-exfil-session-theft-shared-c2
 */
const SOCKET_2026_04: readonly string[] = [
  'aecccajigpipkpioaidignbgbeekglkd', 'akebbllmckjphjiojeioooidhnddnplj', 'akifdnfipbeoonhoeabdicnlcdhghmpn', 'akkkopcadaalekbdgpdikhdablkgjagd',
  'alkfljfjkpiccfgbeocbbjjladigcleg', 'alllblhkgghelnejlggmmgjbkdabidie', 'amkkjdjjgiiamenbopfpdmjcleecjjgg', 'amnaljnjmgajgajelnplfmidgjgbjfhe',
  'bbjdlbemjklojnbifkgameepcafflmem', 'bdnanfggeppmkfhkgmpojkhanoplkacc', 'bfoofgelpmalhcmedaaeogahlmbkopfd', 'bgdkbjcdecedfoejdfgeafdodjgfohno',
  'bnchgibgpgmlickioneccggfobljmhjc', 'bpljfbcejldmgeoodnogeefaihjdgbam', 'cbfhnceafaenchbefokkngcbnejached', 'cbnekafldflkmngbgmbnfmchjaelnhem',
  'cdpiopekjeonfjeocbfebemgocjciepp', 'cehdkmmfadpplgchnbjgdngdcjmhlfcc', 'cljengcehefhflhoahaambmkknjekjib', 'clpgopiimdjcilllcjncdkoeikkkcfbi',
  'cmeoegkmpbpcoabhlklbamfeidebgmdf', 'cmlbghnlnbjkdgfjlegkbjmadpbmlgjb', 'cnibdhllkgidlgmaoanhkemjeklneolk', 'cpnfioldnmhaihohppoaebillnambcgn',
  'dbohcpohlgnhgjmfkakoniiplglpfhcb', 'dcamdpfclondppklabgkfaofjccpioil', 'dljlpildgknddpnahppkihgodokfjbnd', 'dlpiookhionidajbiopmaajeckifeehn',
  'dmaibhbbpmdihedidicfeigilkbobcog', 'dohenclhhdfljpjlnpjnephpccbdgmmb', 'dpdemambcedffmnkfmkephnhhnclmcio', 'ejlcbfmhjbkgohopdkijfgggbikgbacb',
  'eljfpgehlncincemdmmnebmnlcmfamhm', 'enmmilgindjmffoljaojkcgloakmloen', 'eoklnfefipnjfeknpmigmogeeepddcch', 'fddajeklkkggbnppabbhkdmnkdjindlo',
  'fibgndhgobbaaekmnneapojgkcehaeac', 'fjfhejmbhpabkacpoddjbcfandjoacmb', 'flkdjodmoefccepdihipjdlianmkmhgc', 'fmajpchoiahphjiligpmghnhmabolhoh',
  'gaafhblhbnkekenogcjniofhbicchlke', 'gbaoddbbpompjhmilbgiaapkkakldlpc', 'gbhhgipmedccnankkjchgcidiigmioio', 'gfhcdakcnpahfdealajmhcapnhhablbp',
  'gipmochingljoikdjakkdolfcbphmlom', 'glofhphmolanicdaddgkmhfmjidjkaem', 'haochenfmhglpholokliifmlpafilfdc', 'hbobdcfpgonejphpemijgjddanoipbkj',
  'hdmppejcahhppjhkncagagopecddokpi', 'heljkmdknlfhiecpknceodpbokeipigo', 'hiofkndodabpioiheinoiojjobadpgmj', 'hkbihmjhjmehlocilifheeaeiljabenb',
  'hlmdnedepbbihmbddepemmbkenbnoegd', 'hmlnefhgicedcmebmkjdcogieefbaagl', 'hnpbijogiiaegambgpaenjbcbgaeimlf', 'ibelidmkbnjmmpjgfibbdbkamgcbnjdm',
  'ihbkmfoadnfjgkpdmgcboiehapkiflme', 'ijccacgjefefdpglhclnbpfjlcbagafm', 'ijfmkphjcogaealhjgijjfjlkpdhhojk', 'ijpgccpmogehkjhdmomckpkfcpbjlmnj',
  'imjmnghlhiimodfkdkgnfplhlobehnpm', 'jddinhnhplibccfmniaakhffpjpnaglp', 'jmopjanoebpdbopigcbpjhiigmjolikk', 'jnmmbmkmbkcccpihjgnhjmhhkokfdnfe',
  'jodocbbdcdclkhjkibnlfhbmllcpfkfo', 'kahcolfecjbejjjadhjafmihdnifonjf', 'kblomapfkjidbbbdllmofkcakcenkmec', 'kbmindomjiejdikjaagfdbdfpnlanobi',
  'kbnkkecifeppobnemkielnpagifkobki', 'kjnakdbpijigdbfepipnbafnhbcfdkga', 'kknakidneabpfgepadgpkibalcnabnnh', 'klglejfbdeipgklgaepnodpjcnhaihkd',
  'kmiidcaojgeepjlccoalkdimgpfnbagj', 'lcijkepobdokkgmefebkiejhealgblle', 'ldmnhdllijbchflpbmnlgndfnlgmkgif', 'lefndgfmmbdklidbkeifpgclmpnhcilg',
  'lfkknbmaifjomagejflmjklcmpadmmdg', 'ljbgkfbiifhpgpipepnfefijldolkhlm', 'lmcpbhamfpbonaenickjclacodolkbdl', 'lmgenhmehbcolpikplhkoelmagdhoojn',
  'lnajjhohknhgemncbaomjjjpmpdigedg', 'maeccdadgnadblfddcmanhpofobhgfme', 'mdcfennpfgkngnibjbpnpaafcjnhcjno', 'medkneifmjcpgmmibfppjpfjbkgbgebl',
  'mheomooihiffmcgldolenemmplpgoahn', 'mmbbjakjlpmndjlbhihlddgcdppblpka', 'mmbkmjmlnhocfcnjmbchmflamalekbnb', 'mmecpiobcdbjkaijljohghhpfgngpjmk',
  'nbgligggjfgkpphhghhjdoiefbimgooc', 'ncpdkpcgmdhhnmcjgiiifdhefmekdcnf', 'ndajcmifndknmkckdcdefkpgcodciggk', 'nelbpdjegmhhgpfcjclhdmkcglimkjpp',
  'nkacmelgoeejhjgmmgflbcdhonpaplcg', 'nmegibgeklckejdlfhoadhhbgcdjnojb', 'nodobilhjanebkafmpihkpoabiggnnfl', 'oanpifaoclmgmflmddlgkikfaggejobn',
  'obifanppcpchlehkjipahhphbcbjekfa', 'ocflhkadmmnlbieoiiekfcdcmjcfeahe', 'odeccdcabdffpebnfancpkepjeecempn', 'oejhnncfanbaogjlbknmlgjpleachclf',
  'ogbaedmbbmmipljceodeimlckohbnfan', 'ogogpebnagniggbnkbpjioobomdbmdcj', 'ojkbafekojdcedacileemekjdfdpkbkf', 'pdgaknahllnfldmclpcllpieafkaibmf',
  'peflgkmfmoijonfgcjdlpnnfdegnlaji', 'phfkdailnomcbcknpdmokejhellbecjb', 'pkghgkfjhjghinikeanecbgjehojfhdg', 'pllkanemicadpcmkfodglahcocfdgkhj'
]

/**
 * Socket Threat Research, Kush Pandya, 23 December 2026: 6 extensions that pose as companions of the game Rust and steal Steam sessions, copied from its
 * indicators of compromise on 25 December 2026.
 * https://socket.dev/blog/rust-steam-chrome-extensions
 */
const SOCKET_2026_12: readonly string[] = [
  'cheeofhhlmmbgcelmhkfagmaiglkajhi', 'delnfaddfehffgbdgbhkikddflbnnfen', 'dlhcgfbkaihoilahhakondhppbofkgip', 'mhedjnlenajlhadpohabpomicppncjjl',
  'ogcpbhbjncimifeddnganmnenhmigkhe', 'opdgebcofolhljbpplokmaomdjeiinne'
]

export const BLOCKED_EXTENSIONS: readonly BlockedExtension[] = [...SOCKET_2026_04, ...SOCKET_2026_12].map((id) => ({ id, reason: 'malware' }))
