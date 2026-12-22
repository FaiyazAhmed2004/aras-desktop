"""Batch-generates pre-recorded multi-variation neural voice clips for ARAS Desktop tutorials.

Run from aras-desktop/:
    uv run --with edge-tts scripts/generate_tutorial_audio.py
"""

import asyncio
from pathlib import Path
import edge_tts

VOICE = "en-US-EmmaNeural"
RATE = "+1%"
PITCH = "-3Hz"

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "audio" / "tutorials"

# Three warm, lively, factually grounded spoken variations per tutorial step.
STEP_VARIATIONS: dict[str, list[str]] = {
    # --- Circular Fish Tank ---
    "tank-overview": [
        "Welcome to the fish tank! Right here is where our lively Red Tilapia swim, and believe it or not, their everyday waste actually starts the magic—feeding the filters and our lush Azolla plants.",
        "Here’s the heart of the system—our circular fish tank. The Red Tilapia live right inside, and as they swim and eat, they release nutrients that travel out to feed the filters and Azolla beds.",
        "Take a look at the circular fish tank! This cozy home keeps our Red Tilapia happy, while their natural waste kicks off the whole aquaponics cycle for the filters and plants.",
    ],
    "tank-grid": [
        "Notice that mesh grid resting right on top? It keeps our curious tilapia safely inside the tank and stops leaves or debris from dropping in—and you can lift it right off for feeding or cleaning.",
        "Up top sits the removable protective grid. Think of it like a smart safety lid: fish stay safely in, stray debris stays out, and it lifts easily whenever it’s time to feed or inspect the water.",
        "See how the top grid lifts smoothly away? During normal operation it protects the tank from falling debris and keeps the fish secure, while still giving easy access for care and maintenance.",
    ],
    "tank-healthy-fish": [
        "When oxygen and water quality are right on point, look how relaxed the tilapia are—cruising smoothly through the middle of the tank above the sand, stones, and plants with easy, steady tail beats.",
        "Now that’s what happy fish look like! With clean, well-aerated water, our Red Tilapia glide calmly through mid-water, weaving gently past the plants and stones.",
        "In a healthy tank, everything feels effortless. The tilapia swim evenly through the center of the water column—a clear visual sign that oxygen and filtration are doing their job.",
    ],
    "tank-low-oxygen": [
        "Uh-oh—watch what happens when dissolved oxygen drops too low! The fish slow down, swim right up to the surface, and start gulping air, leaving ripples on top as a clear warning to check aeration.",
        "Here’s a critical sensor case: low dissolved oxygen. Notice how all three tilapia rise to the top, tilt nose-up, and gasp at the water surface—telling us immediately that the tank needs more air.",
        "When the oxygen sensor catches a drop, the fish give us an unmistakable clue. They cluster near the surface and gulp air, sending out ripples so we know right away to inspect the air supply.",
    ],
    "tank-dirty-filters": [
        "Now look what happens if the filters need cleaning. Solid waste builds up instead of clearing out, turning the tank water murky brown—a clear signal that it’s time for filter maintenance.",
        "See how the water shifts to murky brown? That’s what we see when the filter array is overdue for cleaning and can’t trap fish waste effectively anymore.",
        "When filter cleaning is due, clarity drops fast. The bright aqua water turns cloudy brown, letting us know right away that the filter stages need attention.",
    ],
    "tank-restored": [
        "And just like that, balance is back! With fresh aeration and clean filters, the water clears right back to sparkling aqua, the grid settles into place, and the tilapia return to calm swimming.",
        "Much better! Once the air supply and filters are back in top shape, the tank clears up nicely and our fish glide comfortably back down to their happy mid-water cruise.",
        "Everything back in harmony—clear water, steady oxygen, protective grid closed, and relaxed Red Tilapia swimming smoothly again.",
    ],
    # --- Azolla Growing Beds ---
    "azolla-overview": [
        "Meet our Azolla growing beds! Stacking these three shallow trays vertically saves floor space while giving the system three parallel layers of natural plant filtration.",
        "Here are the three stacked Azolla trays. Instead of spreading out across a huge floor area, this vertical rack packs plenty of living plant power right alongside the tank.",
        "Look at this neat three-tier rack—each shallow tray holds a floating carpet of Azolla working in parallel to naturally clean the water.",
    ],
    "azolla-what-is-it": [
        "So what exactly is Azolla? It’s a tiny, fast-growing floating water fern with fine roots dangling underneath—loving shallow sunlit water and forming this lush green mat.",
        "Azolla might look like a simple green blanket, but it’s actually a super fast-growing floating fern! Its delicate roots hang right into the shallow water where all the nutrient uptake happens.",
        "This vibrant green carpet is Azolla—a hardy floating water fern that thrives on sunlight and water nutrients, growing quickly across the surface of every tray.",
    ],
    "azolla-ion-uptake": [
        "Now watch the magic up close! After the filters clear out solid waste, dissolved nitrogen and phosphorus ions remain—and Azolla roots soak them right up as plant food, purifying the water naturally.",
        "See those green nitrogen and violet phosphorus ions drifting into the trays? That’s dinner time for Azolla! Its roots absorb those excess nutrients out of the water so the fish stay safe.",
        "Here’s where biology shines: the floating Azolla fronds pull dissolved nitrogen and phosphorus ions straight out of the water, turning fish-waste nutrients into healthy plant growth.",
    ],
    "azolla-system-benefits": [
        "Why is Azolla such a superstar in ARAS? It keeps nutrient levels safe for the fish, helps prevent unwanted algae, and extra Azolla can even be harvested as nutritious, protein-rich fish feed!",
        "Azolla pulls double duty for the whole system—polishing the water so the tilapia stay healthy, shading out algae, and giving you a renewable green snack you can harvest back for the fish.",
        "By clearing excess nitrogen and phosphorus across all three tiers, Azolla protects water quality naturally while growing fresh, nutrient-packed feed right on the rack.",
    ],
    "azolla-dirty-filters": [
        "Watch what happens if the upstream filters need cleaning—murky brown water and solid waste spill into these shallow trays instead of clear water, warning us to clean the filters so Azolla roots stay healthy.",
        "Here’s why the filters come first! When filter maintenance is overdue, cloudy brown water reaches the Azolla beds, reminding us to clean the filter array before solids smother the plant roots.",
        "Notice the tray water turning murky brown? That’s our visual cue that upstream filters need cleaning so the Azolla beds only receive clear, filtered water.",
    ],
    "azolla-restored": [
        "With clean filters and thriving Azolla mats, the tray water stays crystal clear and flows gently by gravity from all three raised beds right back down into the fish tank.",
        "All clean and balanced again! Clear water glides smoothly beneath the lush green Azolla and drains effortlessly back home to the Red Tilapia.",
        "When everything works together, these three elevated trays keep the Azolla vibrant and return fresh, clean water back into the fish tank.",
    ],
    # --- Aeration Air Pump ---
    "air-pump-how-it-works": [
        "Here’s our aeration air pump! It pulls fresh air in through the front vents and pushes steady airflow out through four separate rear outlets—one for the fish tank and three for the Azolla beds. Remember, it pumps air only, never water!",
        "Meet the little powerhouse underneath the beds. This pump draws room air through its front vents and sends four independent streams of air out the back—supplying oxygen, never pumping water.",
        "Watch how the air pump works: fresh air enters at the front, gets pressurized inside, and shoots out four dedicated rear outlets heading separately to the fish tank and each Azolla tray.",
    ],
    "air-pump-healthy-effect": [
        "When the pump is humming along nicely, all four outlets feed steady streams of bubbles through the air stones—keeping dissolved oxygen high so the tilapia breathe comfortably and Azolla roots stay healthy.",
        "Look at those four steady airflow streams! Continuous aeration keeps oxygen-rich bubbles rising in the tank and beds, giving both the fish and plant roots the oxygen they need to thrive.",
        "Proper airflow makes all the difference—steady bubbles from all four outlets keep dissolved oxygen balanced across the entire aquaponics system.",
    ],
    "air-pump-low-airflow": [
        "Now look at the whole aeration circuit if the pump slows down or stops. The bubbles vanish across all four amber lines to the tank and beds—dissolved oxygen drops, and the fish rise to the surface gasping until airflow is restored!",
        "Here’s why this pump matters so much. If airflow cuts out, the air stones go quiet in both the tank and Azolla trays, causing oxygen to fall and triggering the tilapia to gasp at the surface.",
        "Watch the chain reaction when the air pump faults: the indicator flashes warning red, aeration bubbles fade away across the tank and beds, and the fish immediately swim to the top looking for air.",
    ],
    # --- Five-Stage Filter Array ---
    "filter-1-pre": [
        "First up in our five-stage lineup is the Pre-Filter! Water from the fish tank arrives here first, where large dirt, coarse solid waste, and unwanted particles are caught right away.",
        "Stage one—the Pre-Filter. Think of it as the front gatekeeper, trapping big solid chunks and debris before the water moves deeper into the filter array.",
        "Water enters the filter array right here at the Pre-Filter, screening out heavy dirt and large solid particles so the next stages don’t get overwhelmed.",
    ],
    "filter-2-biomass-1": [
        "Next is the First Biomass Filter—our main workhorse stage! It traps remaining suspended fish solids while starting the biological breakdown of waste in the water.",
        "Stage two is the First Biomass Filter. This cylinder catches finer suspended fish waste while giving beneficial biology a place to start breaking down organic matter.",
        "Moving into the First Biomass Filter, remaining suspended solids from the fish tank are captured here as biological filtration gets underway.",
    ],
    "filter-3-biomass-2": [
        "Stage three is the Second Biomass Filter. It provides extra biological filtration, housing beneficial bacteria that help convert fish waste into clean, plant-friendly nutrients.",
        "Here’s the Second Biomass Filter—doubling down on biological treatment so helpful bacteria can polish water quality and prepare nutrients for the Azolla beds.",
        "In the Second Biomass Filter, thriving beneficial bacteria give the water a second wave of biological cleaning, keeping the system stable and healthy.",
    ],
    "filter-4-ph": [
        "Now we reach stage four—the pH Filter! This stage helps buffer and steady the water’s pH so conditions stay comfortable and balanced for both the Red Tilapia and the Azolla.",
        "Stage four is our pH Filter, working quietly to keep water acidity and alkalinity balanced right where the fish and plants feel most at home.",
        "Next up, the pH Filter helps stabilize water pH before it returns to the growing beds—protecting both fish comfort and healthy plant growth.",
    ],
    "filter-5-return": [
        "Finally, stage five—the Return Filter! It performs one last polishing pass to catch any remaining fine impurities so clear, nutrient-rich water heads smoothly out to the Azolla beds.",
        "Last stop in the array is the Return Filter, giving the water a final crisp polish before sending clean, nutrient-bearing water onward to the plants.",
        "Stage five, the Return Filter, removes any leftover fine specks—making sure the water leaving the filter array is clear and ready for the Azolla trays.",
    ],
    "filter-maintenance-impact": [
        "And here’s what happens across the whole system when the filters need cleaning! All five filter collars flash amber as murky brown water and waste solids slip through the pipes, Azolla trays, and fish tank—telling us maintenance is due.",
        "Watch the system-wide effect when filter cleaning is overdue: solid waste passes right through the array, turning the pipes, beds, and fish tank cloudy brown until the filters are cleaned.",
        "If the five-stage filter array needs maintenance, you can’t miss the sign—murky brown water circulates through the clear pipes, trays, and tank so you know right away it’s time to clean the filters.",
    ],
}


async def generate_all():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    total = sum(len(lines) for lines in STEP_VARIATIONS.values())
    done = 0
    for step_id, lines in STEP_VARIATIONS.items():
        for idx, text in enumerate(lines, start=1):
            out_path = OUT_DIR / f"{step_id}_v{idx}.mp3"
            communicate = edge_tts.Communicate(text, voice=VOICE, rate=RATE, pitch=PITCH)
            await communicate.save(str(out_path))
            done += 1
            print(f"[{done}/{total}] {out_path.name} ({out_path.stat().st_size} bytes)")


if __name__ == "__main__":
    asyncio.run(generate_all())
