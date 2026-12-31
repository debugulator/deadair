// Internet services, cloud regions and where checks are run from.
// Status pages checked for the "Internet services" list.
export const SERVICES = {
  Cloudflare: "https://www.cloudflarestatus.com",
  Akamai: "https://www.akamaistatus.com",
  GitHub: "https://www.githubstatus.com",
  DigitalOcean: "https://status.digitalocean.com",
  Linode: "https://status.linode.com",
  Vercel: "https://www.vercel-status.com",
  Atlassian: "https://status.atlassian.com",
  Twilio: "https://status.twilio.com",
  Discord: "https://discordstatus.com",
};

// Cloud regions: id, label, longitude, latitude. Each one is contacted directly from your browser.
const t = s =>
  s
    .trim()
    .split("\n")
    .map(l => {
      const [id, label, lon, lat] = l.split("|");
      return { id, label, lon: +lon, lat: +lat };
    });

export const CLOUDS = [
  {
    id: "aws",
    name: "AWS",
    url: r => `https://dynamodb.${r}.amazonaws.com/ping`,
    regions: t(`
us-east-1|N. Virginia|-77.5|39
us-east-2|Ohio|-83|40
us-west-1|N. California|-121.9|37.3
us-west-2|Oregon|-119.7|45.8
ca-central-1|Montreal|-73.6|45.5
ca-west-1|Calgary|-114.1|51
mx-central-1|Querétaro|-100.4|20.6
sa-east-1|São Paulo|-46.6|-23.5
eu-west-1|Dublin|-6.3|53.3
eu-west-2|London|-0.1|51.5
eu-west-3|Paris|2.3|48.9
eu-central-1|Frankfurt|8.7|50.1
eu-central-2|Zurich|8.5|47.4
eu-north-1|Stockholm|18|59.3
eu-south-1|Milan|9.2|45.5
eu-south-2|Zaragoza|-0.9|41.6
af-south-1|Cape Town|18.4|-33.9
il-central-1|Tel Aviv|34.8|32.1
me-central-1|UAE|54.4|24.4
me-south-1|Bahrain|50.6|26.1
ap-south-1|Mumbai|72.9|19.1
ap-south-2|Hyderabad|78.5|17.4
ap-southeast-1|Singapore|103.8|1.3
ap-southeast-2|Sydney|151.2|-33.9
ap-southeast-3|Jakarta|106.8|-6.2
ap-southeast-4|Melbourne|145|-37.8
ap-southeast-5|Malaysia|101.7|3.1
ap-southeast-6|Auckland|174.8|-36.9
ap-southeast-7|Bangkok|100.5|13.8
ap-northeast-1|Tokyo|139.7|35.7
ap-northeast-2|Seoul|127|37.6
ap-northeast-3|Osaka|135.5|34.7
ap-east-1|Hong Kong|114.2|22.3
ap-east-2|Taipei|121.5|25`),
  },
  {
    id: "azure",
    name: "Azure",
    url: r => `https://${r}.api.cognitive.microsoft.com/`,
    opaque: 1,
    regions: t(`
eastus|Virginia|-78.4|37.4
eastus2|Virginia 2|-78.2|36.7
centralus|Iowa|-93.6|41.6
northcentralus|Illinois|-87.6|41.9
southcentralus|Texas|-98.5|29.4
westus|California|-122.4|37.8
westus2|Washington|-119.9|47.2
westus3|Phoenix|-112.1|33.4
canadacentral|Toronto|-79.4|43.7
canadaeast|Quebec City|-71.2|46.8
brazilsouth|São Paulo|-46.6|-23.6
northeurope|Dublin|-6.3|53.4
westeurope|Amsterdam|4.9|52.4
uksouth|London|-0.1|51.6
ukwest|Cardiff|-3.2|51.5
francecentral|Paris|2.4|48.8
germanywestcentral|Frankfurt|8.7|50.2
switzerlandnorth|Zurich|8.6|47.5
norwayeast|Oslo|10.8|59.9
swedencentral|Gävle|17.1|60.7
italynorth|Milan|9.2|45.4
spaincentral|Madrid|-3.7|40.4
polandcentral|Warsaw|21|52.2
qatarcentral|Doha|51.5|25.3
uaenorth|Dubai|55.3|25.3
southafricanorth|Johannesburg|28|-26.2
centralindia|Pune|73.9|18.6
southindia|Chennai|80.2|13
jioindiawest|Jamnagar|70.1|22.5
eastasia|Hong Kong|114.2|22.4
southeastasia|Singapore|103.8|1.4
australiaeast|Sydney|151.2|-33.8
newzealandnorth|Auckland|174.8|-36.8
japaneast|Tokyo|139.8|35.6
japanwest|Osaka|135.5|34.6
koreacentral|Seoul|127|37.5
indonesiacentral|Jakarta|106.8|-6.3
malaysiawest|Kuala Lumpur|101.7|3.2`),
  },
  {
    id: "oracle",
    name: "Oracle Cloud",
    url: r => `https://objectstorage.${r}.oraclecloud.com/`,
    opaque: 1,
    regions: t(`
us-ashburn-1|Ashburn|-77.5|39.1
us-phoenix-1|Phoenix|-112.1|33.5
ca-toronto-1|Toronto|-79.4|43.6
mx-queretaro-1|Querétaro|-100.4|20.7
sa-bogota-1|Bogotá|-74.1|4.7
sa-santiago-1|Santiago|-70.7|-33.4
sa-saopaulo-1|São Paulo|-46.7|-23.5
uk-london-1|London|-0.2|51.5
eu-frankfurt-1|Frankfurt|8.6|50.1
eu-madrid-1|Madrid|-3.7|40.5
eu-stockholm-1|Stockholm|18.1|59.3
il-jerusalem-1|Jerusalem|35.2|31.8
me-jeddah-1|Jeddah|39.2|21.5
me-riyadh-1|Riyadh|46.7|24.7
me-dubai-1|Dubai|55.3|25.2
me-abudhabi-1|Abu Dhabi|54.4|24.5
af-johannesburg-1|Johannesburg|28.1|-26.2
ap-mumbai-1|Mumbai|72.8|19
ap-singapore-1|Singapore|103.9|1.3
ap-tokyo-1|Tokyo|139.7|35.6
ap-seoul-1|Seoul|127.1|37.6
ap-sydney-1|Sydney|151.1|-33.9`),
  },
  {
    id: "alibaba",
    name: "Alibaba Cloud",
    url: r => `https://oss-${r}.aliyuncs.com/`,
    opaque: 1,
    regions: t(`
cn-hangzhou|Hangzhou|120.2|30.3
cn-shanghai|Shanghai|121.5|31.2
cn-beijing|Beijing|116.4|39.9
cn-shenzhen|Shenzhen|114.1|22.5
cn-hongkong|Hong Kong|114.1|22.3
me-east-1|Dubai|55.2|25.2`),
  },
];

// Background on places that have been down for a long time, so they aren't mistaken for breaking news.
export const KNOWN_DOWN = {
  "aws:me-south-1":
    "Drone strikes damaged this region in March 2026. In September 2026 AWS said it couldn't restore anything stored only here.",
};

// "Check any site" asks one volunteer machine in each of these countries.
export const CHECK_FROM =
  "US CA MX BR AR CL GB FR DE ES IT SE PL UA TR IL AE ZA KE NG IN SG ID JP KR HK TW AU NZ RU".split(" ");

/* ---------- Layout ---------- */
