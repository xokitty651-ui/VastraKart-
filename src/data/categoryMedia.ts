import catBlouseImg from '../assets/images/cat_blouse_couture_1795458345772.jpg';
import catEthnicImg from '../assets/images/cat_ethnic_wear_1795458345840.jpg';
import catWesternImg from '../assets/images/cat_western_wear_1795458345749.jpg';
import catWeddingImg from '../assets/images/cat_wedding_wear_1795458346434.jpg';
import catMensImg from '../assets/images/cat_mens_wear_1795458347539.jpg';
import catOwnFabricImg from '../assets/images/cat_own_fabric_1795458348193.jpg';
import aiAtelierImg from '../assets/images/ai_couture_atelier_1795457807077.jpg';

export const CATEGORY_EDITORIAL_IMAGES: Record<string, string> = {
  Blouse: catBlouseImg,
  'Ethnic Wear': catEthnicImg,
  'Western Wear': catWesternImg,
  'Wedding Wear': catWeddingImg,
  "Men's Wear": catMensImg,
  'Own Fabric': catOwnFabricImg,
  'Custom Designs': aiAtelierImg,
};

const LEGACY_DEFAULT_IMAGE_PATHS = new Set([
  '/images/saree-blouse.jpg',
  '/images/kurti-ethnic.jpg',
  '/images/western-dress.jpg',
  '/images/bridal-lehenga.jpg',
  '/images/mens-tailoring.jpg',
  '/images/own-fabric.jpg',
  '/images/custom-design.jpg',
]);

export function resolveCategoryImage(categoryName: string, dbImageUrl?: string | null): string {
  if (dbImageUrl && !LEGACY_DEFAULT_IMAGE_PATHS.has(dbImageUrl)) {
    return dbImageUrl;
  }
  return CATEGORY_EDITORIAL_IMAGES[categoryName] || aiAtelierImg;
}
