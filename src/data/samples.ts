import type {
  SamplePreset,
  TargetLanguage,
  VideoTone,
  VideoVisualTheme,
  VideoVoice,
} from '../types/summarizer';

export const TARGET_LANGUAGES: { value: TargetLanguage; nativeName: string }[] = [
  { value: 'English', nativeName: 'English' },
  { value: 'Spanish', nativeName: 'Español' },
  { value: 'French', nativeName: 'Français' },
  { value: 'German', nativeName: 'Deutsch' },
  { value: 'Hindi', nativeName: 'हिन्दी' },
  { value: 'Portuguese', nativeName: 'Português' },
  { value: 'Japanese', nativeName: '日本語' },
  { value: 'Italian', nativeName: 'Italiano' },
];

export const SUMMARY_LENGTH_OPTIONS = [
  {
    value: 'short' as const,
    label: 'Short',
    description: '2–3 concise sentences',
  },
  {
    value: 'medium' as const,
    label: 'Medium',
    description: 'Overview + key takeaways',
  },
  {
    value: 'long' as const,
    label: 'Long',
    description: 'Comprehensive digest',
  },
];

export const VIDEO_VOICE_OPTIONS: {
  value: VideoVoice;
  label: string;
  description: string;
}[] = [
  { value: 'Kore', label: 'Kore', description: 'Warm & articulate' },
  { value: 'Puck', label: 'Puck', description: 'Bright & energetic' },
  { value: 'Charon', label: 'Charon', description: 'Deep & authoritative' },
  { value: 'Fenrir', label: 'Fenrir', description: 'Crisp & commanding' },
  { value: 'Zephyr', label: 'Zephyr', description: 'Calm & conversational' },
];

export const VIDEO_TONE_OPTIONS: {
  value: VideoTone;
  label: string;
  ttsStyle: string;
}[] = [
  {
    value: 'Clear Educator',
    label: 'Clear Educator',
    ttsStyle: 'Clear, engaging, well-paced educational explainer narrator',
  },
  {
    value: 'Executive Briefing',
    label: 'Executive Briefing',
    ttsStyle: 'Confident, concise executive briefing presenter',
  },
  {
    value: 'Warm Storyteller',
    label: 'Warm Storyteller',
    ttsStyle: 'Warm, expressive documentary storyteller',
  },
  {
    value: 'Conversational',
    label: 'Conversational',
    ttsStyle: 'Natural, friendly, conversational host',
  },
];

export const VIDEO_VISUAL_THEME_OPTIONS: {
  value: VideoVisualTheme;
  label: string;
}[] = [
  { value: 'mint-studio', label: 'Mint Studio' },
  { value: 'editorial-light', label: 'Editorial Paper' },
  { value: 'midnight-slate', label: 'Midnight Slate' },
];

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: 'grid-storage',
    label: 'Grid Battery Storage',
    category: 'Energy Infrastructure',
    url: 'https://energyreview.example.org/grid-scale-battery-storage-2026',
    urlTitle: 'Global Grid-Scale Battery Deployment Surpasses 240 GWh',
    text: `Global utility-scale battery storage capacity expanded by 64% over the past twelve months, driven by sharp declines in lithium-iron-phosphate cell manufacturing costs and faster grid interconnection approvals. Energy regulators across Europe, North America, and East Asia now treat four-hour and eight-hour battery arrays as primary peaking capacity rather than experimental pilot projects. In California and Texas, utility-scale batteries routinely supply over 18% of evening peak electricity demand, displacing natural gas peaker turbines and reducing wholesale price spikes during summer heatwaves. However, grid operators warn that transmission bottlenecks remain the single largest obstacle to connecting newly built storage facilities. Modern solid-state and sodium-ion chemistries are simultaneously entering commercial pilot phases to reduce reliance on critical minerals and extend discharge durations beyond twelve hours. Analysts conclude that pairing automated market bidding software with co-located solar and storage plants will cut renewable curtailment by half before 2030.`,
  },
  {
    id: 'deep-sea-microbes',
    label: 'Deep-Sea Carbon Capture',
    category: 'Marine Biology',
    url: 'https://oceanscience.example.edu/hydrothermal-microbes-carbon-cycling',
    urlTitle: 'Chemosynthetic Microbes Double Deep-Ocean Carbon Fixation Estimates',
    text: `A three-year expedition across Pacific hydrothermal vent fields has revealed that chemosynthetic bacteria fix carbon at nearly double the rate previously recorded in marine biogeochemical models. Using autonomous benthic rovers equipped with Raman spectrometers, marine biologists measured continuous metabolic activity at depths exceeding 3,400 meters without any sunlight. These microbial mats convert dissolved hydrogen sulfide and methane into stable organic compounds that nourish dense communities of tube worms, crustaceans, and deep-sea mollusks. Significantly, isotopic tracing confirms that roughly 28% of this newly synthesized biomass settles into surrounding abyssal sediments, locking carbon away for centuries. Researchers caution that proposed deep-sea seabed mining operations could disrupt these slow-recovering ecosystems before their role in global climate regulation is fully quantified. Consequently, international marine conservation panels are evaluating expanded protection zones around active tectonic ridge systems.`,
  },
  {
    id: 'urban-transit',
    label: 'Urban Rail Modernization',
    category: 'Civic Planning',
    url: 'https://civicpolicy.example.net/automated-metro-signaling-study',
    urlTitle: 'How Communications-Based Train Control Transforms Commuter Reliability',
    text: `Metropolitan transit authorities upgrading legacy fixed-block rail lines to communications-based train control have achieved a 32% increase in peak-hour passenger throughput without laying new track. By continuously transmitting train position, braking curves, and speed telemetry over encrypted trackside wireless networks, automated signaling safely reduces the minimum headway between trains from four minutes to ninety seconds. Commuter surveys in Madrid, Singapore, and Toronto show that on-time reliability improved to 97.4% within the first year of deployment, encouraging measurable mode shifts away from private automobiles. In addition, regenerative braking coordination allows accelerating trains to draw surplus electrical power directly from nearby decelerating trains, lowering traction energy consumption by 19%. While upfront civil retrofits require multi-year weekend service adjustments, municipal auditors found that reduced maintenance costs and higher farebox recovery offset capital expenses within eight years.`,
  },
];
