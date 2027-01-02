// Provide a repeatable soft-drink catalogue, pack formats, customers and shift staff.
import type { Recipe } from '@/features/planning/model';
import type { Customer } from '@/features/operations/api';
import { skuCount } from './lineSchedule';
export const areas = [
  'Nasr City',
  'Giza',
  'Alexandria',
  'Heliopolis',
  'Tanta',
  'Ismailia',
  'Mansoura',
  'Maadi',
  'Fayoum',
  'Aswan',
  'Damietta',
  'Suez',
  'Zagazig',
  'New Cairo',
  'Luxor',
  'Banha',
  'October City',
  'Port Said',
];
const fruit = [
  'Mango',
  'Peach',
  'Red grape',
  'Orange',
  'Lime',
  'Pomegranate',
  'Guava',
  'Apple',
  'Berry',
  'Grapefruit',
  'Pineapple',
  'Apricot',
];
const packs = [
  ['Nectar', 250, 'carton', 'Straw kit'],
  ['Sparkling', 330, 'can', 'Can end'],
  ['Juice', 1000, 'PET', 'Tamper cap'],
  ['Iced tea', 500, 'PET', 'Sports cap'],
  ['Flavoured water', 600, 'PET', 'Flat cap'],
  ['Soda', 200, 'glass', 'Crown seal'],
] as const;
const chains = [
  'Orchard Markets',
  'Park Grocers',
  'Green Basket',
  'Oasis Retail',
  'Shore Stores',
  'Sunrise Hotels',
  'Valley Wholesale',
  'Al Safa Foods',
  'Metro Kitchens',
  'Blue Bay Resorts',
  'Delta Mart',
  'First Stop',
  'Harbour Café',
  'Garden Stores',
  'City Catering',
  'Lotus Distribution',
  'Marina Hotels',
  'Dunes Market',
  'East Express',
  'Canal Trading',
];
export const branches: Customer[] = chains.flatMap((name, i) =>
  areas.map((area, j) => ({ code: 'BR-' + (1000 + i * areas.length + j), name, area }))
);
export const staff = [
  'Malak Ali',
  'Farah Kamal',
  'Amr Adel',
  'Mostafa Nour',
  'Nada Amin',
  'Amira Ahmed',
  'Yassin Fathy',
  'Menna Sami',
  'Sara Emad',
  'Hany Ezz',
  'Nadia Amr',
  'Khaled Salem',
];
export function recipesForPlant(): Recipe[] {
  return Array.from({ length: skuCount }, (_, i) => {
    const format = Math.floor(i / fruit.length),
      [family, volume, pack, seal] = packs[format];
    const name = fruit[i % fruit.length] + ' ' + family;
    const variant = name + ' ' + volume + ' mL';
    return {
      id: 100 + i,
      productId: 100 + i,
      productName: variant + ' · ' + pack,
      name: variant,
      revision: 1,
      output: 1000,
      unit: 'pcs',
      items: [
        {
          materialName: variant + ' blend',
          category: 'Ingredient',
          physicalState: 'Liquid',
          quantity: volume,
          unit: 'L',
          unitCost: 6 + (i % 9),
        },
        {
          materialName: variant + ' ' + pack,
          category: 'Packaging',
          physicalState: 'Solid',
          quantity: 1000,
          unit: 'pcs',
          unitCost: 1 + format * 0.4,
        },
        {
          materialName: seal + ' · ' + variant,
          category: 'Packaging',
          physicalState: 'Solid',
          quantity: 1000,
          unit: 'pcs',
          unitCost: 0.35 + format * 0.1,
        },
      ],
    };
  });
}
