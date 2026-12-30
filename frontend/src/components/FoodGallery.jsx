import { ChefHat, Play, UtensilsCrossed } from 'lucide-react';
import { Card } from './ui';

const VIDEO = {
  src: '/media/kitchen-tour.mp4',
  poster: '/media/kitchen-tour.jpg',
};

const GALLERY = [
  { src: '/media/buffet.jpg', title: "Today's buffet", tag: 'Food' },
  { src: '/media/salad.jpg', title: 'Fresh salads', tag: 'Food' },
  { src: '/media/pizza.jpg', title: 'Hot from the oven', tag: 'Food' },
  { src: '/media/chef.jpg', title: 'Our chefs', tag: 'Kitchen' },
  { src: '/media/cooking.jpg', title: 'Kitchen in action', tag: 'Kitchen' },
  { src: '/media/kitchen.jpg', title: 'The prep team', tag: 'Kitchen' },
];

export default function FoodGallery() {
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl bg-gold-50 text-gold-700 dark:bg-gold-500/10 dark:text-gold-300">
            <ChefHat className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-navy-900 dark:text-white">From our campus kitchen</h2>
            <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
              A look at the meals we serve and the cooks who prepare them.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-50 px-2.5 py-1 text-[11px] font-semibold text-navy-600 dark:bg-navy-800 dark:text-navy-300">
          <UtensilsCrossed className="h-3.5 w-3.5" /> Main Campus Restaurant
        </span>
      </div>

      <div className="grid gap-3 p-5 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="group relative aspect-video overflow-hidden rounded-2xl bg-navy-950">
          <video
            className="h-full w-full object-cover"
            src={VIDEO.src}
            poster={VIDEO.poster}
            controls
            playsInline
            preload="metadata"
          >
            Your browser does not support embedded videos.
          </video>
          <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-navy-950/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
            <Play className="h-3 w-3 fill-gold-400 text-gold-400" /> Kitchen tour
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2">
          {GALLERY.map((image) => (
            <figure
              key={image.src}
              className="group relative aspect-square overflow-hidden rounded-xl bg-navy-100 dark:bg-navy-800"
            >
              <img
                src={image.src}
                alt={image.title}
                loading="lazy"
                className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
              />
              <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy-950/85 to-transparent px-2.5 pb-2 pt-6">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-gold-300">{image.tag}</span>
                <span className="block truncate text-xs font-semibold text-white">{image.title}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </Card>
  );
}
