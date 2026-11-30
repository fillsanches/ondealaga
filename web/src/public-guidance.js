export const floodGuidance = [
  {
    title: 'When an alert arrives',
    items: [
      'Follow Civil Defense updates and local radio. Move to higher ground and stay there until the water recedes and authorities say it is safe.',
      'Keep children out of floodwater, which can be contaminated. If water is rising, move belongings higher only when you can do so safely.',
      'If you are stranded, call the Fire Department (193) or Civil Defense (199) and give your location.',
    ],
  },
  {
    title: 'On the road',
    items: [
      'Do not cross flooded streets on foot or in a vehicle. If possible, park on higher ground, away from trees and poles, and wait safely.',
      'Keep your distance from the vehicle ahead and from buses and trucks, which can push waves toward your car.',
      'If the engine stalls, do not restart it. Call for help and move the car only if it is safe.',
      'If water reaches the bottom edge of the doors, leave the car as soon as you can safely reach higher ground. If you cannot leave safely, call 193 or 199. Reach the roof only if it is safe while you wait for rescue.',
    ],
  },
];

export const emergencyNumbers = [
  ['193', 'Fire Department', 'Rescue or immediate danger.'],
  ['199', 'Civil Defense', 'Disaster or risk in the area.'],
  ['192', 'SAMU', 'Medical emergencies.'],
];

const campaigns = [
  {
    title: 'Donations for communities affected by storms in Paraná',
    description: 'Civil Defense and the Archdiocese of Curitiba organized the collection of water, nonperishable food and hygiene and cleaning supplies for affected communities.',
    place: 'Verê, Ampére e Nova Esperança do Sudoeste, PR',
    date: '2026-11-27',
    endsOn: '2026-12-07',
    url: 'https://www.parana.pr.gov.br/aen/Noticia/Defesa-Civil-e-Arquidiocese-de-Curitiba-arrecadam-doacoes-para-cidades-afetadas-por',
  },
  {
    title: 'Uberlândia campaign for the Zona da Mata',
    description: 'Uberlândia organized donations and began delivering supplies to families displaced by heavy rain in the Zona da Mata.',
    place: 'Juiz de Fora, Ubá e Barbacena, MG',
    date: '2026-02-24',
    archived: true,
    url: 'https://www.uberlandia.mg.gov.br/2026/02/27/prefeitura-de-uberlandia-envia-primeira-remessa-da-campanha-de-doacoes-para-familias-atingidas-pelas-chuvas-na-zona-da-mata/',
  },
  {
    title: 'SOS Chuvas 2026',
    description: 'The Minas Gerais Legislative Assembly and the Brazilian Red Cross collected aid for people affected by floods and landslides.',
    place: 'Juiz de Fora, Ubá e Matias Barbosa, MG',
    date: '2026-02-25',
    endsOn: '2026-04-10',
    archived: true,
    url: 'https://www.almg.gov.br/comunicacao/noticias/arquivos/Campanha-SOS-Chuvas-2026-e-encerrada/',
  },
];

const brazilDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });

export function campaignFeed(now = new Date()) {
  const parts = Object.fromEntries(brazilDate.formatToParts(now).map(part => [part.type, part.value]));
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  return [...campaigns].sort((a, b) => b.date.localeCompare(a.date)).map(campaign => ({
    ...campaign, closed: campaign.archived || Boolean(campaign.endsOn && campaign.endsOn < today),
  }));
}
