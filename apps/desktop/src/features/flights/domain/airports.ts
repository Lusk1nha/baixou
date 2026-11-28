/**
 * The airports the picker offers. Google reads a picked airport by its code (`GRU airport`, spike S8), while a city name
 * can mean another place (`Roma` found no fares for GRU → Rome, `Rome` did). Each line: code | city | airport | country
 * | extra words people may type (English names, nicknames).
 */
const LINES = `
GRU|São Paulo|Guarulhos|Brasil|sp sao paulo
CGH|São Paulo|Congonhas|Brasil|sp
VCP|Campinas|Viracopos|Brasil|sp sao paulo
GIG|Rio de Janeiro|Galeão|Brasil|rio
SDU|Rio de Janeiro|Santos Dumont|Brasil|rio
BSB|Brasília|Presidente Juscelino Kubitschek|Brasil|
CNF|Belo Horizonte|Confins|Brasil|bh
PLU|Belo Horizonte|Pampulha|Brasil|bh
SSA|Salvador|Luís Eduardo Magalhães|Brasil|
REC|Recife|Guararapes|Brasil|
FOR|Fortaleza|Pinto Martins|Brasil|
NAT|Natal|Greater Natal|Brasil|
MCZ|Maceió|Zumbi dos Palmares|Brasil|
AJU|Aracaju|Santa Maria|Brasil|
JPA|João Pessoa|Castro Pinto|Brasil|
SLZ|São Luís|Marechal Cunha Machado|Brasil|
THE|Teresina|Senador Petrônio Portella|Brasil|
BEL|Belém|Val-de-Cans|Brasil|
MAO|Manaus|Eduardo Gomes|Brasil|
POA|Porto Alegre|Salgado Filho|Brasil|
CWB|Curitiba|Afonso Pena|Brasil|
FLN|Florianópolis|Hercílio Luz|Brasil|floripa
NVT|Navegantes|Ministro Victor Konder|Brasil|balneario camboriu itajai
JOI|Joinville|Lauro Carneiro de Loyola|Brasil|
IGU|Foz do Iguaçu|Cataratas|Brasil|iguazu
LDB|Londrina|Governador José Richa|Brasil|
MGF|Maringá|Silvio Name Júnior|Brasil|
GYN|Goiânia|Santa Genoveva|Brasil|
CGB|Cuiabá|Marechal Rondon|Brasil|
CGR|Campo Grande|Campo Grande|Brasil|
VIX|Vitória|Eurico de Aguiar Salles|Brasil|
BPS|Porto Seguro|Porto Seguro|Brasil|
IOS|Ilhéus|Jorge Amado|Brasil|
PMW|Palmas|Brigadeiro Lysias Rodrigues|Brasil|
RBR|Rio Branco|Plácido de Castro|Brasil|
PVH|Porto Velho|Governador Jorge Teixeira|Brasil|
MCP|Macapá|Alberto Alcolumbre|Brasil|
BVB|Boa Vista|Atlas Brasil Cantanhede|Brasil|
UDI|Uberlândia|Ten. Cel. Aviador César Bombonato|Brasil|
RAO|Ribeirão Preto|Leite Lopes|Brasil|
SJP|São José do Rio Preto|Prof. Eribelto Manoel Reino|Brasil|
JDO|Juazeiro do Norte|Orlando Bezerra de Menezes|Brasil|
FEN|Fernando de Noronha|Fernando de Noronha|Brasil|noronha
CXJ|Caxias do Sul|Hugo Cantergiani|Brasil|
EZE|Buenos Aires|Ezeiza|Argentina|
AEP|Buenos Aires|Aeroparque Jorge Newbery|Argentina|
USH|Ushuaia|Malvinas Argentinas|Argentina|
BRC|Bariloche|Teniente Candelaria|Argentina|
MDZ|Mendoza|El Plumerillo|Argentina|
COR|Córdoba|Ingeniero Aeronáutico Ambrosio Taravella|Argentina|
FTE|El Calafate|Comandante Armando Tola|Argentina|
IGR|Puerto Iguazú|Cataratas del Iguazú|Argentina|
SCL|Santiago|Arturo Merino Benítez|Chile|
CJC|Calama|El Loa|Chile|san pedro de atacama atacama
ANF|Antofagasta|Andrés Sabella|Chile|
IQQ|Iquique|Diego Aracena|Chile|
PMC|Puerto Montt|El Tepual|Chile|
PUQ|Punta Arenas|Carlos Ibáñez del Campo|Chile|torres del paine
MVD|Montevidéu|Carrasco|Uruguai|montevideo
PDP|Punta del Este|Laguna del Sauce|Uruguai|
ASU|Assunção|Silvio Pettirossi|Paraguai|asuncion
LIM|Lima|Jorge Chávez|Peru|
CUZ|Cusco|Alejandro Velasco Astete|Peru|cuzco machu picchu
BOG|Bogotá|El Dorado|Colômbia|bogota
MDE|Medellín|José María Córdova|Colômbia|medellin
CTG|Cartagena|Rafael Núñez|Colômbia|
UIO|Quito|Mariscal Sucre|Equador|
GYE|Guayaquil|José Joaquín de Olmedo|Equador|
LPB|La Paz|El Alto|Bolívia|
VVI|Santa Cruz de la Sierra|Viru Viru|Bolívia|
PTY|Cidade do Panamá|Tocumen|Panamá|panama
SJO|San José|Juan Santamaría|Costa Rica|
CUN|Cancún|Cancún|México|cancun
MEX|Cidade do México|Benito Juárez|México|mexico city
HAV|Havana|José Martí|Cuba|
PUJ|Punta Cana|Punta Cana|República Dominicana|
SDQ|Santo Domingo|Las Américas|República Dominicana|
MIA|Miami|Miami|Estados Unidos|
MCO|Orlando|Orlando|Estados Unidos|disney
FLL|Fort Lauderdale|Fort Lauderdale–Hollywood|Estados Unidos|
JFK|Nova York|John F. Kennedy|Estados Unidos|new york ny
EWR|Nova York|Newark Liberty|Estados Unidos|new york ny newark
LGA|Nova York|LaGuardia|Estados Unidos|new york ny
BOS|Boston|Logan|Estados Unidos|
IAD|Washington|Dulles|Estados Unidos|washington dc
ATL|Atlanta|Hartsfield–Jackson|Estados Unidos|
ORD|Chicago|O'Hare|Estados Unidos|
DFW|Dallas|Dallas/Fort Worth|Estados Unidos|
IAH|Houston|George Bush|Estados Unidos|
LAX|Los Angeles|Los Angeles|Estados Unidos|
SFO|São Francisco|San Francisco|Estados Unidos|san francisco
LAS|Las Vegas|Harry Reid|Estados Unidos|
SEA|Seattle|Seattle–Tacoma|Estados Unidos|
YYZ|Toronto|Pearson|Canadá|canada
YUL|Montreal|Trudeau|Canadá|canada
YVR|Vancouver|Vancouver|Canadá|canada
LIS|Lisboa|Humberto Delgado|Portugal|lisbon
OPO|Porto|Francisco Sá Carneiro|Portugal|
FAO|Faro|Faro|Portugal|algarve
FNC|Funchal|Madeira|Portugal|madeira
PDL|Ponta Delgada|João Paulo II|Portugal|acores azores
MAD|Madri|Barajas|Espanha|madrid
BCN|Barcelona|El Prat|Espanha|
AGP|Málaga|Costa del Sol|Espanha|malaga
SVQ|Sevilha|San Pablo|Espanha|sevilla seville
CDG|Paris|Charles de Gaulle|França|france
ORY|Paris|Orly|França|france
LHR|Londres|Heathrow|Reino Unido|london
LGW|Londres|Gatwick|Reino Unido|london
FRA|Frankfurt|Frankfurt|Alemanha|germany
MUC|Munique|Munique|Alemanha|munich
AMS|Amsterdã|Schiphol|Países Baixos|amsterdam holanda
BRU|Bruxelas|Bruxelas|Bélgica|brussels
ZRH|Zurique|Zurique|Suíça|zurich
GVA|Genebra|Genebra|Suíça|geneva
VIE|Viena|Schwechat|Áustria|vienna
FCO|Roma|Fiumicino|Itália|rome italia
MXP|Milão|Malpensa|Itália|milan milano
VCE|Veneza|Marco Polo|Itália|venice venezia
NAP|Nápoles|Capodichino|Itália|naples napoli
FLR|Florença|Peretola|Itália|florence firenze
ATH|Atenas|Eleftherios Venizelos|Grécia|athens
IST|Istambul|Istambul|Turquia|istanbul
DUB|Dublin|Dublin|Irlanda|
CPH|Copenhague|Kastrup|Dinamarca|copenhagen
ARN|Estocolmo|Arlanda|Suécia|stockholm
OSL|Oslo|Gardermoen|Noruega|
HEL|Helsinque|Vantaa|Finlândia|helsinki
PRG|Praga|Václav Havel|Tchéquia|prague
BUD|Budapeste|Ferenc Liszt|Hungria|budapest
WAW|Varsóvia|Chopin|Polônia|warsaw
DXB|Dubai|Dubai|Emirados Árabes|
DOH|Doha|Hamad|Catar|qatar
AUH|Abu Dhabi|Zayed|Emirados Árabes|
TLV|Tel Aviv|Ben Gurion|Israel|
CAI|Cairo|Cairo|Egito|
CMN|Casablanca|Mohammed V|Marrocos|
JNB|Joanesburgo|O. R. Tambo|África do Sul|johannesburg
CPT|Cidade do Cabo|Cidade do Cabo|África do Sul|cape town
LAD|Luanda|Quatro de Fevereiro|Angola|
MPM|Maputo|Maputo|Moçambique|
NRT|Tóquio|Narita|Japão|tokyo japan
HND|Tóquio|Haneda|Japão|tokyo japan
ICN|Seul|Incheon|Coreia do Sul|seoul
PEK|Pequim|Capital|China|beijing
PVG|Xangai|Pudong|China|shanghai
HKG|Hong Kong|Hong Kong|China|
SIN|Singapura|Changi|Singapura|singapore
BKK|Bangcoc|Suvarnabhumi|Tailândia|bangkok
DEL|Nova Délhi|Indira Gandhi|Índia|delhi india
BOM|Mumbai|Chhatrapati Shivaji|Índia|bombaim india
SYD|Sydney|Kingsford Smith|Austrália|
MEL|Melbourne|Tullamarine|Austrália|
AKL|Auckland|Auckland|Nova Zelândia|
`;

export type Airport = {
  code: string;
  city: string;
  name: string;
  country: string;
  /** Lower-case words people may type, without accents. */
  words: string;
};

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

export const AIRPORTS: Airport[] = LINES.trim()
  .split('\n')
  .map((line) => {
    const [code = '', city = '', name = '', country = '', extra = ''] = line.split('|');
    return { code, city, name, country, words: plain(`${city} ${name} ${extra}`) };
  });

/** `São Paulo (GRU)`: what a watch stores and shows, and what the search reads the code from. */
export const airportLabel = (a: Airport) => `${a.city} (${a.code})`;

/** The airport behind a stored label such as `São Paulo (GRU)`, `null` for text typed by older watches. */
export function airportOf(label: string): Airport | null {
  const code = /\(([A-Z]{3})\)\s*$/.exec(label)?.[1];
  return AIRPORTS.find((a) => a.code === code) ?? null;
}

/**
 * Airports for what was typed, best first: the code itself, then cities starting with it, then any word that does.
 * Several words must all match (`sao paulo congonhas`). An empty query lists the busiest few.
 */
export function searchAirports(query: string, limit = 8): Airport[] {
  const q = plain(query);
  if (!q) return AIRPORTS.slice(0, limit);
  const terms = q.split(/\s+/);
  const scored = AIRPORTS.flatMap((a) => {
    const city = plain(a.city);
    const code = a.code.toLowerCase();
    if (!terms.every((t) => `${code} ${a.words}`.includes(t))) return [];
    const rank =
      code === q ? 0 : city.startsWith(q) ? 1 : code.startsWith(q) ? 2 : city.includes(q) ? 3 : 4;
    return [{ a, rank }];
  });
  return scored
    .toSorted((x, y) => x.rank - y.rank)
    .slice(0, limit)
    .map((s) => s.a);
}
