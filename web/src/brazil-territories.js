import { periodQuery } from './query.js';

export const states = new Map([
  ['AC', [12, 'Acre', 'Rio Branco']], ['AL', [27, 'Alagoas', 'Maceió']], ['AP', [16, 'Amapá', 'Macapá']], ['AM', [13, 'Amazonas', 'Manaus']],
  ['BA', [29, 'Bahia', 'Salvador']], ['CE', [23, 'Ceará', 'Fortaleza']], ['DF', [53, 'Distrito Federal', 'Brasília']], ['ES', [32, 'Espírito Santo', 'Vitória']],
  ['GO', [52, 'Goiás', 'Goiânia']], ['MA', [21, 'Maranhão', 'São Luís']], ['MT', [51, 'Mato Grosso', 'Cuiabá']], ['MS', [50, 'Mato Grosso do Sul', 'Campo Grande']],
  ['MG', [31, 'Minas Gerais', 'Belo Horizonte']], ['PA', [15, 'Pará', 'Belém']], ['PB', [25, 'Paraíba', 'João Pessoa']], ['PR', [41, 'Paraná', 'Curitiba']],
  ['PE', [26, 'Pernambuco', 'Recife']], ['PI', [22, 'Piauí', 'Teresina']], ['RJ', [33, 'Rio de Janeiro', 'Rio de Janeiro']], ['RN', [24, 'Rio Grande do Norte', 'Natal']],
  ['RS', [43, 'Rio Grande do Sul', 'Porto Alegre']], ['RO', [11, 'Rondônia', 'Porto Velho']], ['RR', [14, 'Roraima', 'Boa Vista']], ['SC', [42, 'Santa Catarina', 'Florianópolis']],
  ['SP', [35, 'São Paulo', 'São Paulo']], ['SE', [28, 'Sergipe', 'Aracaju']], ['TO', [17, 'Tocantins', 'Palmas']],
]);

export function brazilianState(code) {
  const abbreviation = code?.replace(/^BR-/, '');
  return states.has(abbreviation) ? abbreviation : null;
}

export function capitalSearchHref(period, stateCode) {
  const params = periodQuery(period);
  params.set('capital', stateCode);
  return `/pesquisar?${params}`;
}

export function capitalSearch(code) {
  const state = states.get(code);
  if (!state) return null;
  const [, stateName, capital] = state;
  return {
    label: `${capital}, ${stateName}`,
    apiHref: `/api/localities?${new URLSearchParams({ name: capital, country: 'BR' })}`,
    matches: locality => locality.country_code === 'BR'
      && brazilianState(locality.subdivision_code) === code
      && locality.name.toLocaleLowerCase('pt-BR') === capital.toLocaleLowerCase('pt-BR'),
  };
}
