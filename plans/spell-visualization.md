# NomenOmen — Spell Visualization & Interaction System

## Architecture Supplement — How Every Spell Type Renders on the Map

---

## 1. Spell Visual Effect (VFX) System Architecture

### 1.1 Overview

Every spell in the system has a **visual effect category** that determines how it renders on the PixiJS canvas. Rather than creating unique animations for each of 320+ spells, we categorize spells into **visual effect types** that share rendering logic.

### 1.2 Spell Visual Data Model

Each spell has extended visual data stored in a `spell_visuals` table:

```sql
CREATE TABLE spell_visuals (
  spell_id        UUID REFERENCES spells(id),
  vfx_category    VARCHAR(50),      -- The visual effect category
  vfx_shape       VARCHAR(50),      -- Shape on map: none, circle, cone, line, cube, cylinder, wall, ring, point, aura, beam
  vfx_color       VARCHAR(7),       -- Primary hex color
  vfx_color_secondary VARCHAR(7),   -- Secondary hex color (for gradients/particles)
  vfx_opacity     FLOAT,            -- Opacity 0.0-1.0
  vfx_animation   VARCHAR(50),      -- Animation type: static, pulse, swirl, flicker, expand, rain, drift, crackle
  vfx_particle    VARCHAR(50),      -- Particle type: none, spark, smoke, flame, frost, lightning, dust, bubble, shadow, radiance
  vfx_border      VARCHAR(50),      -- Border style: solid, dashed, glow, fire, frost, lightning, none
  vfx_icon        VARCHAR(100),     -- Icon to show on affected tokens
  vfx_sound       VARCHAR(100),     -- Sound effect name to play
  vfx_duration_type VARCHAR(50),    -- instant_flash, sustained, persistent_zone, toggle
  blocks_vision   BOOLEAN,          -- Does this spell block line of sight? (Fog Cloud, Darkness, etc.)
  blocks_movement BOOLEAN,          -- Does this spell block movement? (Wall of Force, etc.)
  creates_terrain VARCHAR(50),      -- Creates terrain: none, difficult, hazard
  terrain_damage  VARCHAR(50),      -- Terrain damage per turn (e.g., 2d6 fire)
  PRIMARY KEY (spell_id)
);
```

### 1.3 VFX Rendering Pipeline

```mermaid
flowchart LR
    A[Spell Cast] --> B[Determine VFX Category]
    B --> C[Get Shape + Size from spell data]
    C --> D[Create PixiJS Container on Effects Layer]
    D --> E[Apply Color + Opacity + Animation]
    E --> F[Add Particles if applicable]
    F --> G[Play Sound Effect]
    G --> H{Duration Type}
    H -->|instant_flash| I[Play 1-2 second animation then fade]
    H -->|sustained| J[Maintain while concentration active]
    H -->|persistent_zone| K[Stay on map for duration]
    H -->|toggle| L[Toggle on/off like Light/Darkness]
```

---

## 2. Visual Effect Categories

### 2.1 Category Definitions

| VFX Category | Description | Map Rendering | Example Spells |
|---|---|---|---|
| `explosion` | Burst of energy from a point | Expanding circle that flashes then leaves persistent zone (if duration) | Fireball, Shatter, Thunderwave |
| `beam` | Line from caster to target | Animated line with particles | Scorching Ray, Eldritch Blast, Witch Bolt |
| `cone` | Cone shape from caster | Triangular zone with particle fill | Burning Hands, Cone of Cold, Color Spray |
| `aura` | Emanation around a creature | Glowing circle around token | Shield of Faith, Bless, Spirit Guardians |
| `cloud` | Obscuring area | Semi-opaque filled zone that blocks vision | Fog Cloud, Stinking Cloud, Cloudkill |
| `zone_damage` | Persistent damage area | Colored zone with animated border | Wall of Fire, Moonbeam, Spirit Guardians, Cloud of Daggers |
| `zone_control` | Area that affects movement/behavior | Colored zone with texture | Web, Entangle, Grease, Spike Growth |
| `wall` | Line/wall barrier | Thick line or narrow rectangle | Wall of Fire, Wall of Force, Wall of Stone, Wind Wall |
| `projectile` | Ranged spell attack | Animated projectile from caster to target | Fire Bolt, Ray of Frost, Chromatic Orb |
| `buff` | Positive effect on target | Glowing outline on affected tokens | Haste, Shield, Mage Armor, Bless |
| `debuff` | Negative effect on target | Dark or colored outline on affected tokens | Hex, Hunters Mark, Hold Person, Bestow Curse |
| `summon` | Creature or object appears | Spawn animation (portal/glow) + new token | Conjure Animals, Spiritual Weapon, Animate Dead |
| `terrain_change` | Alters the map terrain | Map texture change in zone | Plant Growth, Move Earth, Stone Shape |
| `darkness` | Creates area of no-light | Dark overlay that blocks dynamic lighting | Darkness, Hunger of Hadar |
| `light` | Creates light | New light source on map | Light, Dancing Lights, Daylight, Faerie Fire |
| `illusion` | Creates false imagery | Semi-transparent image/token placed by DM | Minor Illusion, Major Image, Silent Image |
| `teleport` | Instant movement | Vanish + appear animation | Misty Step, Dimension Door, Thunder Step |
| `healing` | Restorative effect | Green/golden glow on target | Cure Wounds, Healing Word, Mass Heal |
| `utility` | No significant map visual | Icon only on affected token | Detect Magic, Comprehend Languages, Identify |
| `transformation` | Changes a creature | Token morph/overlay | Polymorph, Enlarge/Reduce, Alter Self |
| `divination` | Reveals information | Subtle pulse or highlight | Detect Magic, See Invisibility, Scrying |
| `melee_spell` | Touch-range spell attack | Flash effect on target | Shocking Grasp, Inflict Wounds, Vampiric Touch |

---

## 3. Detailed Spell Visualization by School

### 3.1 Evocation — Damage Spells

#### Area of Effect (AoE) Damage

| Spell | Level | Shape | Size | Color | Animation | Particles | Special |
|---|---|---|---|---|---|---|---|
| Burning Hands | 1 | Cone | 15ft | Orange/Red | Expanding burst | Flame sparks | Instant flash |
| Thunderwave | 1 | Cube | 15ft | Light Blue | Expanding ring | Wind/dust | Instant flash + push indicators |
| Shatter | 2 | Sphere | 10ft radius | Silver/White | Expanding shockwave | Glass shards | Instant flash |
| Fireball | 3 | Sphere | 20ft radius | Orange/Red | Expanding explosion | Flame + smoke | Instant flash, fire particles linger 1s |
| Ice Storm | 4 | Cylinder | 20ft radius, 40ft high | White/Blue | Rain from above | Ice chunks | Instant flash, creates difficult terrain zone |
| Cone of Cold | 5 | Cone | 60ft | Ice Blue | Expanding frost wave | Frost crystals | Instant flash |
| Chain Lightning | 6 | Point→Chain | Targets | Electric Blue | Chain links between targets | Lightning arcs | Animated beam jumps between targets |
| Delayed Blast Fireball | 7 | Sphere | 20ft radius | Deep Orange | Glowing orb → explosion | Intense flames | Bead placed first, DM triggers explosion |
| Sunburst | 8 | Sphere | 60ft radius | Golden | Blinding flash | Light motes | Instant flash, very large |
| Meteor Swarm | 9 | 4x Spheres | 40ft radius each | Orange/Red | 4 impacts from above | Massive flames + debris | Instant, most dramatic animation |

#### Single Target Damage

| Spell | Level | Shape | Color | Animation | Particles |
|---|---|---|---|---|---|
| Fire Bolt | Cantrip | Projectile | Orange | Fireball flies to target | Flame trail |
| Ray of Frost | Cantrip | Beam | Ice Blue | Ice ray to target | Frost crystals, slows |
| Eldritch Blast | Cantrip | Beam(s) | Purple/Green | Energy beam(s) to target | Eldritch sparks |
| Sacred Flame | Cantrip | Point (from above) | Golden | Pillar of light on target | Holy radiance |
| Scorching Ray | 2 | 2-3 Beams | Orange | Multiple fire rays | Flame trails |
| Chromatic Orb | 1 | Projectile | Color varies by damage type | Orb flies to target | Matching element particles |
| Guiding Bolt | 1 | Projectile | Golden | Radiant bolt | Light trail, target glows (next attack advantage) |
| Lightning Bolt | 3 | Line | Electric Blue | 100ft line from caster | Lightning arcs along path |
| Blight | 4 | Point | Dark Green/Brown | Withering effect on target | Dead leaves, decay |
| Disintegrate | 6 | Beam | Green | Intense beam to target | Dust particles (if kills, token dissolves) |

#### Touch Damage

| Spell | Level | Color | Animation | Particles |
|---|---|---|---|---|
| Shocking Grasp | Cantrip | Electric Blue | Lightning flash on target | Sparks |
| Inflict Wounds | 1 | Dark Red | Dark energy burst on target | Shadow wisps |
| Vampiric Touch | 3 | Dark Red → Green | Red drain from target + green heal on caster | Blood particles → life particles |
| Chill Touch | Cantrip | Ghostly Green | Spectral hand grabs target | Ghost particles |

### 3.2 Evocation — Zone/Persistent Spells

| Spell | Level | Shape | Size | Color | Duration | Animation | Special Behavior |
|---|---|---|---|---|---|---|---|
| Moonbeam | 2 | Cylinder | 5ft radius | Silver/Blue | Conc, 1min | Pulsing light column | Can be moved 60ft/turn by caster. Zone deals damage on enter or start of turn. |
| Call Lightning | 3 | Point | 5ft (strike) | Electric Blue | Conc, 10min | Lightning bolt from sky on each use | Persistent storm cloud icon. DM/caster clicks to strike. |
| Wall of Fire | 4 | Wall/Ring | 60ft long or 20ft ring | Orange/Red | Conc, 1min | Animated flames along wall | One side deals damage. Wall blocks vision partially. |
| Flame Strike | 5 | Cylinder | 10ft radius | Orange + White | Instant | Fire + radiance from above | Half fire, half radiant damage |
| Blade Barrier | 6 | Wall/Ring | 100ft long | Silver | Conc, 10min | Spinning blade particles | Deals damage, provides cover |
| Prismatic Wall | 9 | Wall | 90ft long | Rainbow | 10min | 7-color cycling layers | Each layer has different effect |

### 3.3 Conjuration Spells

| Spell | Level | Shape | Size | Color | Animation | Special Behavior |
|---|---|---|---|---|---|---|
| Fog Cloud | 1 | Sphere | 20ft radius | White/Gray | Slow swirl | **BLOCKS VISION** — Creates heavy obscurement. Dynamic lighting treats zone as opaque wall. Tokens inside are hidden. |
| Cloud of Daggers | 2 | Cube | 5ft | Silver | Spinning daggers | Persistent zone, damage on enter or start of turn |
| Stinking Cloud | 3 | Sphere | 20ft radius | Yellow/Green | Slow drift | **BLOCKS VISION** partially. CON save or poisoned. Cloud has drift animation. |
| Conjure Animals | 3 | N/A | N/A | Green portal | Swirl portal → tokens | Summons creature tokens controlled by caster. DM selects beasts from list. |
| Conjure Minor Elementals | 4 | N/A | N/A | Element color | Element portal | Spawn elemental tokens |
| Cloudkill | 5 | Sphere | 20ft radius | Sickly Green | Dense drift | **BLOCKS VISION**. Moves 10ft per round (wind direction set by DM). Poison damage. |
| Conjure Elemental | 5 | N/A | N/A | Element color | Large portal | Spawn large elemental token |
| Heroes Feast | 6 | N/A | N/A | Golden | Feast table appears | Utility — no map visual, buff icons on participants |
| Plane Shift | 7 | Point | N/A | Rainbow | Shimmering portal | Target vanishes from map |
| Gate | 9 | N/A | 20ft portal | Dark Purple | Massive portal animation | Large token-sized portal on map |

### 3.4 Abjuration Spells

| Spell | Level | Visual | Color | Animation | On Token |
|---|---|---|---|---|---|
| Shield | 1 | Aura flash | Transparent Blue | Brief shield flash on caster (reaction) | Shield icon, +5 AC indicator |
| Mage Armor | 1 | Aura | Faint Blue | Subtle glow outline | Armor icon |
| Shield of Faith | 1 | Aura | Golden | Floating shield orbiting token | Shield icon, +2 AC |
| Protection from Evil and Good | 1 | Aura | White | Faint holy circle around token | Protection icon |
| Warding Bond | 2 | Link | Golden | Line connecting two tokens | Bond icon on both |
| Counterspell | 3 | Point | Purple | Energy burst intercepting spell | Brief flash (reaction) |
| Dispel Magic | 3 | Point | White | Dissolving effect on target | Removes buff/debuff visuals |
| Banishment | 4 | Point | Purple | Target fades/shimmers out | Token becomes semi-transparent or hidden |
| Wall of Force | 5 | Wall | Transparent/Blue | Faint shimmering wall | **BLOCKS MOVEMENT + VISION** — Invisible but outlined. Indestructible. |
| Globe of Invulnerability | 6 | Sphere | 10ft radius | Transparent Blue | Shimmering dome | Spells below 6th level cannot enter |
| Antimagic Field | 8 | Sphere | 10ft radius | Dull Gray | Subtle suppression effect | Suppresses all magic in zone |

### 3.5 Transmutation Spells

| Spell | Level | Visual | Color | Animation | Special |
|---|---|---|---|---|---|
| Enlarge/Reduce | 2 | Token | N/A | Token grows/shrinks | Token size changes (Medium→Large or Small). Stats adjust. |
| Haste | 3 | Aura | Yellow/Lightning | Speed lines around token | Speed doubled, extra action indicator, +2 AC |
| Slow | 3 | Aura | Gray/Brown | Sluggish waves around token | Speed halved, -2 AC indicator |
| Polymorph | 4 | Token | Green shimmer | Morph animation | Token image changes to new form. Stats swap. HP tracking changes. |
| Stone Shape | 4 | Point | Gray | Stone reshaping | DM modifies wall segments on map |
| Animate Objects | 5 | Tokens | Varies | Objects glow and gain token | Spawn mini-tokens for animated objects |
| Move Earth | 5 | Zone | Brown | Terrain reshaping | DM can modify terrain zones |
| Disintegrate | 6 | Beam | Green | Intense disintegration ray | If kills: token dissolves into dust particles |
| Reverse Gravity | 7 | Cylinder | 50ft radius | Purple | Floating tokens, debris rising | Affected tokens get elevation, movement restricted |
| Shapechange | 9 | Token | Rainbow shimmer | Full morph | Token completely changes to new creature |
| Time Stop | 9 | N/A | Sepia/Amber | Everything tints amber | Other tokens freeze, only caster can act |

### 3.6 Enchantment Spells

| Spell | Level | Visual | Color | Animation | On Token |
|---|---|---|---|---|---|
| Charm Person | 1 | Point | Pink | Hearts/charm sparkle on target | Charmed icon |
| Command | 1 | Point | Purple | Brief authority pulse | Brief icon flash |
| Hold Person | 2 | Point | Yellow | Paralysis bands on target | Paralyzed icon, token cannot move |
| Suggestion | 2 | Point | Subtle Purple | Whisper tendrils | Charmed icon (subtle) |
| Fear | 3 | Cone | Dark Purple/Red | 30ft cone of shadow | Frightened icon on affected |
| Confusion | 4 | Sphere | 10ft radius | Swirling rainbow | Confused icon, random movement |
| Dominate Person | 5 | Point | Deep Purple | Mind control tendrils | Dominated icon (DM controls target) |
| Hold Monster | 5 | Point | Yellow | Strong paralysis bands | Paralyzed icon |
| Irresistible Dance | 6 | Point | Rainbow | Dancing animation on token | Target dances (disadvantage on attacks, no movement) |
| Mass Suggestion | 6 | Sphere | Range | Subtle Purple | Charmed icons on multiple targets |
| Power Word Stun | 8 | Point | Electric White | Stunning flash | Stunned icon (no save if HP < 150) |
| Power Word Kill | 9 | Point | Dark Red | Death energy | Instant death if HP < 100. Token death animation. |

### 3.7 Necromancy Spells

| Spell | Level | Visual | Color | Animation | Special |
|---|---|---|---|---|---|
| Chill Touch | Cantrip | Projectile | Ghostly Green | Spectral hand | No healing icon on target |
| False Life | 1 | Self | Gray | Brief dark glow | Temp HP added |
| Ray of Sickness | 1 | Projectile | Sickly Green | Green ray | Poisoned condition on hit |
| Animate Dead | 3 | Point | Dark Green | Corpse rises animation | Spawn skeleton/zombie token from dead creature |
| Blight | 4 | Point | Dark Green/Brown | Withering drain | Plant creatures take max damage |
| Circle of Death | 6 | Sphere | 60ft radius | Dark Gray/Black | Death energy wave | Massive necrotic AoE |
| Create Undead | 6 | Point | Dark Green | Dark ritual animation | Spawn ghoul tokens |
| Finger of Death | 7 | Beam | Dark Green | Death ray | If kills humanoid → zombie token spawns |

### 3.8 Illusion Spells

| Spell | Level | Visual | Color | Animation | Special Behavior |
|---|---|---|---|---|---|
| Minor Illusion | Cantrip | DM-placed | Customizable | Semi-transparent object | DM places a custom image/token. Players see it as real until investigated. |
| Silent Image | 1 | DM-placed | Customizable | Semi-transparent, larger | DM places image up to 15ft cube. Can be moved. |
| Mirror Image | 1 | Self | Translucent copies | 3 duplicate tokens around caster | Extra translucent tokens (d20 to hit determines which) |
| Blur | 2 | Self | Hazy | Token becomes slightly blurry | Disadvantage on attacks against |
| Major Image | 3 | DM-placed | Fully opaque to players | Any image | DM places realistic-looking image. Can include sound, smell description. |
| Greater Invisibility | 4 | Self | N/A | Token becomes invisible to enemies | Token only visible to caster and DM. Faint outline for party. |
| Hallucinatory Terrain | 4 | Zone | Customizable | Terrain overlay | DM changes map appearance in an area (cosmetic only) |
| Mirage Arcane | 7 | Zone | Customizable | Full terrain change | Can include tactile elements — actually changes terrain properties |
| Project Image | 7 | Token | Normal | Duplicate token at distance | DM controls copy, can cast through it |

### 3.9 Divination Spells

| Spell | Level | Visual | On Map |
|---|---|---|---|
| Detect Magic | 1 | Faint pulse from caster | Magical items/creatures get subtle glow (caster only) |
| Detect Evil and Good | 1 | Faint pulse from caster | Matching creatures get subtle indicator (caster only) |
| See Invisibility | 2 | Eyes glow | Invisible tokens become visible to this character |
| Clairvoyance | 3 | Sensor | DM places invisible sensor token. Caster can see through it. |
| Arcane Eye | 4 | Eye token | Invisible eye token that caster controls on map |
| Scrying | 5 | No map visual | Opens separate view/window for caster |
| True Seeing | 6 | Eyes glow | All illusions appear translucent, invisible things visible |
| Foresight | 9 | Faint golden glow | Advantage on everything indicator |

---

## 4. Cloud & Obscurement System

### 4.1 How Vision-Blocking Spells Work

Several spells create areas that block vision. This is critical for the dynamic lighting system.

```mermaid
flowchart TB
    A[Spell cast: Fog Cloud / Darkness / etc.] --> B[Create AoE zone on map]
    B --> C[Register zone in lighting engine]
    C --> D{Zone type?}
    D -->|Heavy Obscurement| E[Completely blocks light rays]
    D -->|Lightly Obscured| F[Dim effect - disadvantage on Perception]
    D -->|Magical Darkness| G[Blocks all light including darkvision]
    
    E --> H[Ray-casting treats zone as opaque wall]
    F --> I[Apply dim overlay - tokens still visible]
    G --> J[Even darkvision cannot see through]
    
    H --> K[Tokens inside zone hidden from outside]
    K --> L[Tokens inside zone are effectively blinded]
    L --> M[Attacks into/out of zone have disadvantage]
```

### 4.2 Obscurement Types

| Type | Visual | Lighting Behavior | Game Effect | Example Spells |
|---|---|---|---|---|
| **Lightly Obscured** | Semi-transparent overlay (30% opacity) | Dim light effect within zone | Disadvantage on Perception checks relying on sight | Fog Cloud (edge), Drizzle |
| **Heavily Obscured** | Opaque overlay (80% opacity with swirl) | Blocks all light rays through zone | Effectively blinded — cannot see in or through | Fog Cloud (center), Darkness, Stinking Cloud |
| **Magical Darkness** | Solid black overlay | Blocks ALL light including darkvision | Only truesight, blindsight, or Devils Sight can see | Darkness (2nd level), Hunger of Hadar |
| **Dim Light** | Slightly darkened overlay | Reduces bright to dim | Disadvantage on Perception | Natural dim areas, Dancing Lights edges |

### 4.3 Spell-Specific Cloud Behaviors

#### Fog Cloud
- **Shape:** Sphere, 20ft radius (scales with level: +20ft per slot)
- **Visual:** White/gray swirling fog, animated drift
- **Lighting:** Blocks all light rays through the zone
- **Movement:** Static, centered on point
- **Interaction:** Wind spells (Gust of Wind) disperse it instantly. DM can set wind direction.
- **Duration:** Concentration, up to 1 hour
- **Token behavior:** Tokens inside invisible to tokens outside. All attack rolls in/out/through have disadvantage.

#### Darkness
- **Shape:** Sphere, 15ft radius
- **Visual:** Solid black sphere
- **Lighting:** Blocks ALL light, including magical light of 2nd level or lower. Darkvision cannot penetrate.
- **Exception:** Devils Sight warlock invocation, Truesight, Blindsight can see through
- **Interaction:** Light spell of 3rd+ level overlaps → both cancel in overlap area
- **Duration:** Concentration, up to 10 minutes
- **Special rendering:** If caster has Devils Sight, they see normally inside (client-side filter)

#### Stinking Cloud
- **Shape:** Sphere, 20ft radius
- **Visual:** Yellow-green noxious cloud with drift animation
- **Lighting:** Heavily obscured (blocks vision)
- **Movement:** Static
- **Interaction:** On start of turn inside: CON save or spend action retching (incapacitated until end of turn)
- **Duration:** Concentration, up to 1 minute
- **Auto-prompt:** System auto-prompts CON save for each creature at start of their turn if inside

#### Cloudkill
- **Shape:** Sphere, 20ft radius
- **Visual:** Dense sickly green fog
- **Lighting:** Heavily obscured
- **Movement:** **MOVES 10ft per round** in a direction set by DM (wind direction). System auto-moves at start of caster's turn.
- **Interaction:** Poison damage on enter or start of turn. CON save for half.
- **Duration:** Concentration, up to 10 minutes
- **Special:** Cloud moves — if it reaches a token, auto-prompts save

#### Sleet Storm
- **Shape:** Cylinder, 20ft radius, 40ft high
- **Visual:** White/blue ice storm with falling particles
- **Lighting:** Lightly obscured
- **Terrain:** Creates difficult terrain in zone
- **Interaction:** DEX save or fall prone on entering or starting turn in zone. Concentration check on taking damage (extinguishes flames).
- **Duration:** Concentration, up to 1 minute

#### Incendiary Cloud
- **Shape:** Sphere, 20ft radius
- **Visual:** Fiery orange/red cloud
- **Lighting:** Heavily obscured
- **Movement:** Moves 10ft per round (same as Cloudkill)
- **Damage:** 10d8 fire on enter or start of turn (DEX save half)
- **Duration:** Concentration, up to 1 minute

### 4.4 Implementation: Vision-Blocking Zones

```typescript
interface VisionBlockingZone {
  id: string
  mapId: string
  spellId: string
  shape: 'sphere' | 'cylinder' | 'cube'
  center: { x: number, y: number }
  radius: number                    // in grid cells
  obscurementLevel: 'light' | 'heavy' | 'magical_darkness'
  blocksDarkvision: boolean         // true for Darkness, Hunger of Hadar
  blocksAllVision: boolean          // true for magical darkness
  exceptVisionTypes: string[]       // ['truesight', 'blindsight', 'devils_sight']
  movesPerRound: number             // 0 for static, 10 for Cloudkill/Incendiary
  moveDirection: number             // angle in degrees (for moving clouds)
  causesCondition: string | null    // 'poisoned', 'blinded', etc.
  conditionSaveDC: number | null
  conditionSaveAbility: string | null
  damagePerTurn: string | null      // '5d8 poison'
  damageSaveDC: number | null
  damageSaveAbility: string | null
  createsdifficultTerrain: boolean
}
```

**Ray-casting integration:**
1. During lighting calculation, ray-cast checks for:
   - Wall segments (from `map_walls`)
   - Vision-blocking spell zones (from `VisionBlockingZone`)
2. If ray intersects a vision-blocking zone:
   - For `heavy` / `magical_darkness`: ray is blocked (same as wall)
   - For `light`: ray passes but zone is dimmed
3. If token is INSIDE a heavy/magical zone:
   - Token cannot see out (all vision blocked)
   - Token can see other tokens inside same zone within 5ft (for melee)
4. If token has `truesight` or `blindsight`: ignore all obscurement

---

## 5. Persistent Spell Zone System

### 5.1 Spells That Create Persistent Map Zones

These spells place ongoing effects on the map that interact with tokens:

| Spell | Zone Type | Shape | Size | Duration | On-Enter Effect | Start-of-Turn Effect | Visual |
|---|---|---|---|---|---|---|---|
| Cloud of Daggers | Damage | Cube | 5ft | Conc, 1min | 4d4 slashing | 4d4 slashing | Silver spinning blades |
| Moonbeam | Damage | Cylinder | 5ft r | Conc, 1min | 2d10 radiant (CON save) | 2d10 radiant | Silver moonlight column (movable) |
| Spirit Guardians | Aura | Sphere | 15ft r (around caster) | Conc, 10min | WIS save: 3d8 radiant/necrotic | Same | Spectral warriors orbiting caster |
| Spike Growth | Terrain | Sphere | 20ft r | Conc, 10min | 2d4 piercing per 5ft moved | — | Spiky brambles overlay |
| Web | Terrain | Cube | 20ft | Conc, 1hr | DEX save or restrained | Restrained check | White web overlay |
| Entangle | Terrain | Square | 20ft | Conc, 1min | STR save or restrained | Restrained check | Green vines overlay |
| Grease | Terrain | Square | 10ft | 1min | DEX save or prone | — | Shiny slick overlay |
| Hunger of Hadar | Zone | Sphere | 20ft r | Conc, 1min | 2d6 cold (start) + 2d6 acid (end) | Both | Pitch black with tentacles, blocks all vision |
| Sickening Radiance | Zone | Sphere | 30ft r | Conc, 10min | CON save: 4d10 radiant + exhaustion | Same | Dim greenish light |
| Dawn | Damage | Cylinder | 30ft r | Conc, 1min | 4d10 radiant (CON half) | Same | Brilliant sunlight column |
| Insect Plague | Damage | Sphere | 20ft r | Conc, 10min | 4d10 piercing (CON half) | Same | Swarm of insects particles |
| Blade Barrier | Wall | Wall | 100ft long | Conc, 10min | 6d10 slashing (DEX half) | Pass through: same | Spinning silver blades wall |

### 5.2 Auto-Trigger System

When a token enters or starts turn in a persistent spell zone:

```mermaid
flowchart TB
    A[Token enters zone OR start of turn in zone] --> B{Zone has on-enter/start effect?}
    B -->|Yes| C[Check if token is immune/exempt]
    C -->|Exempt: e.g. caster of Spirit Guardians allies| D[Skip]
    C -->|Not exempt| E{Requires save?}
    E -->|Yes| F[Auto-roll save for NPCs / Prompt for PCs]
    F --> G{Save result}
    G -->|Fail| H[Apply full effect - damage/condition]
    G -->|Success| I[Apply half damage / no condition]
    E -->|No| J[Apply effect automatically]
    H --> K[Update HP / Add condition]
    I --> K
    J --> K
    K --> L[Broadcast changes via WebSocket]
    L --> M[Update combat log]
```

### 5.3 Movable Spell Zones

Some spells allow the caster to move the zone on their turn:

| Spell | Movement | How |
|---|---|---|
| Moonbeam | 60ft per turn | Caster drags zone to new position as action |
| Flaming Sphere | 30ft per turn | Caster drags sphere as bonus action |
| Cloudkill | 10ft per round (auto) | DM sets wind direction, system auto-moves |
| Incendiary Cloud | 10ft per round (auto) | Same as Cloudkill |
| Dancing Lights | 60ft per turn | Caster repositions lights as bonus action |
| Spiritual Weapon | 20ft per turn | Caster moves and attacks as bonus action |

---

## 6. Wall Spells System

### 6.1 Wall Spell Rendering

Wall spells create barriers on the map that interact with movement and lighting:

| Spell | Length | Height | Thickness | Blocks Movement | Blocks Vision | Blocks Light | Damage | Visual |
|---|---|---|---|---|---|---|---|---|
| Wall of Fire | 60ft | 20ft | 1ft | No (can pass through) | Partially | Partially | 5d8 fire (one side) | Animated flame wall |
| Wall of Force | 100ft | Variable | None | **YES — Impassable** | Transparent | No | None | Faint shimmer line |
| Wall of Stone | 100ft | Variable | 6 inches | YES | YES | YES | None | Gray stone texture |
| Wall of Ice | 100ft | Variable | 1ft | YES (10 HP per panel) | YES | YES | 10d6 cold when formed | Ice blue wall segments |
| Wall of Thorns | 60ft | 10ft | 5ft | Difficult terrain | YES | Partially | 7d8 piercing to pass | Thorny hedge overlay |
| Wind Wall | 50ft | 15ft | 1ft | Blocks projectiles | No | No | 3d8 bludgeoning | Swirling air particles |
| Prismatic Wall | 90ft | 30ft | N/A | YES | YES (opaque) | YES | Multiple effects | 7-color animated bands |
| Blade Barrier | 100ft | 20ft | 5ft | Difficult terrain | Yes (hazy) | Partially | 6d10 slashing | Spinning blade particles |

### 6.2 Wall Placement UI

1. DM selects "Cast Wall of Fire"
2. Map enters wall placement mode:
   - Click to start wall segment
   - Click to add points (creates curved/angled wall)
   - Double-click to finish
   - For Wall of Fire: indicator shows which side deals damage (arrow)
3. Wall renders as thick line/rectangle on map
4. Walls integrate with lighting system (if they block light)
5. Walls integrate with pathfinding (if they block movement)

---

## 7. Summoned Creature System

### 7.1 Summon Spell Flow

When a summoning spell is cast:

1. Caster casts spell (e.g., Conjure Animals)
2. DM selects which creatures to summon from a filtered creature list
3. System spawns creature tokens on the map near caster
4. Summoned tokens:
   - Have a special "summoned" border (glowing green)
   - Are controlled by the summoner (or DM, depending on spell)
   - Appear in initiative order (right after summoner's turn)
   - Have a tag linking them to the spell (so dismissing drops all)
   - Auto-disappear when concentration is lost or spell ends

### 7.2 Summoned Creature Types

| Spell | What's Summoned | Token Count | Controlled By | Duration |
|---|---|---|---|---|
| Find Familiar | Familiar creature | 1 | Player | Until dismissed |
| Spiritual Weapon | Floating weapon | 1 (object) | Caster (bonus action attacks) | 1 minute |
| Conjure Animals | Beasts | 1/2/4/8 | DM (acts on caster's turn) | Conc, 1hr |
| Conjure Minor Elementals | Elementals | 1/2/4/8 | DM | Conc, 1hr |
| Animate Dead | Skeletons/Zombies | 1-3+ | Caster commands as bonus action | 24hrs |
| Summon Beast (Tashas) | Spirit beast | 1 | Caster | Conc, 1hr |
| Conjure Elemental | Elemental | 1 | Independent (may turn hostile) | Conc, 1hr |
| Animate Objects | Animated objects | Up to 10 | Caster (bonus action) | Conc, 1min |
| Create Undead | Ghouls | 3 | Caster commands | 24hrs |

---

## 8. Buff/Debuff Visual System

### 8.1 Token Visual Overlays

Buffs and debuffs show as visual effects on the token:

| Effect Type | Visual Rendering | Example Spells |
|---|---|---|
| AC Bonus | Blue shield icon + number | Shield (+5), Shield of Faith (+2), Mage Armor (set to 13+DEX) |
| Speed Bonus | Green speed lines | Haste, Longstrider, Expeditious Retreat |
| Speed Reduction | Orange chains | Slow, Ray of Frost, Web |
| Attack Bonus | Red sword glow | Bless (+d4), Magic Weapon |
| Resistance | Gray diamond icon + type | Protection from Energy, Stoneskin |
| Advantage | Green up arrows | Faerie Fire (advantage on attacks against), True Strike |
| Disadvantage | Red down arrows | Bane (-d4), Blindness |
| Invisibility | Token becomes transparent | Invisibility, Greater Invisibility |
| Enlarged | Token grows to next size | Enlarge/Reduce (enlarge) |
| Reduced | Token shrinks to smaller size | Enlarge/Reduce (reduce) |
| Flying | Wings/levitation icon | Fly |
| Polymorphed | Token image changes | Polymorph — token swaps to new form |
| Concentration | 🔮 glow + spell name | Any concentration spell |
| Temp HP | Purple HP bar overlay | False Life, Armor of Agathys, Heroism |
| Marked | Crosshair icon | Hunters Mark, Hex |

### 8.2 Stacking Visual Rules

- Multiple buffs stack visually (icons line up below token)
- Most prominent effect gets the border color
- Concentration always shows as primary indicator
- Conflicting effects: highest-level spell wins (others shown grayed)
- DM can toggle verbose/minimal visual mode

---

## 9. Spell Interaction Rules Engine

### 9.1 Spell Combinations and Conflicts

The rules engine handles these interactions automatically:

| Interaction | Rule | System Behavior |
|---|---|---|
| Same spell twice | Cannot stack | Second casting has no additional effect |
| Two concentration spells | New one drops old | Auto-drop previous concentration |
| Darkness + Light (2nd or lower) | Darkness wins | Light spell suppressed in overlap |
| Darkness + Light (3rd+) | Both cancel in overlap | Clear area where they overlap |
| Dispel Magic on zone | Zone ends | Remove AoE zone from map |
| Counterspell on spell | Spell fails | No effect occurs, spell slot used |
| Antimagic Field | Suppresses all | All magical effects, items, and zones suppressed in area |
| Globe of Invulnerability | Blocks low-level spells | Spells below 6th level cannot enter |
| Fog Cloud + Gust of Wind | Fog disperses | Remove fog zone |
| Web + fire damage | Web burns away | Remove web zone, creatures take 2d4 fire |

### 9.2 Damage Type Interactions

The system auto-applies these based on damage type vs spell/creature properties:

| Damage Type | Visual Color | Common Sources |
|---|---|---|
| Acid | Green | Acid Splash, Melf's Acid Arrow |
| Bludgeoning | Gray/Brown | Catapult, Earthen Grasp |
| Cold | Ice Blue | Ray of Frost, Cone of Cold, Ice Storm |
| Fire | Orange/Red | Fire Bolt, Fireball, Wall of Fire |
| Force | Purple/Violet | Magic Missile, Eldritch Blast |
| Lightning | Electric Blue | Lightning Bolt, Call Lightning |
| Necrotic | Dark Green/Black | Chill Touch, Blight, Circle of Death |
| Piercing | Silver | Ice Knife, Spike Growth |
| Poison | Sickly Green | Poison Spray, Cloudkill |
| Psychic | Pink/Purple | Vicious Mockery, Phantasmal Force |
| Radiant | Golden/White | Guiding Bolt, Spirit Guardians |
| Slashing | Silver/Red | Cloud of Daggers, Blade Barrier |
| Thunder | Light Blue/White | Thunderwave, Shatter |

---

## 10. Spell Data Enhancement for Visualization

### 10.1 Updated Spell Table Fields

Add to the existing `spells` table:

```sql
ALTER TABLE spells ADD COLUMN vfx_category VARCHAR(50);
ALTER TABLE spells ADD COLUMN vfx_data JSONB; -- Full visual configuration
```

The `vfx_data` JSONB contains:

```typescript
interface SpellVFXData {
  // Shape and targeting
  targetType: 'self' | 'single' | 'multi' | 'point' | 'area'
  aoeShape: 'none' | 'sphere' | 'cone' | 'cube' | 'line' | 'cylinder' | 'wall' | 'ring'
  aoeSize: number           // in feet
  aoeScaling: string | null // e.g., "+20ft per slot level"
  
  // Visual rendering
  primaryColor: string      // hex color
  secondaryColor: string    // hex color
  opacity: number           // 0.0-1.0
  animation: 'none' | 'pulse' | 'swirl' | 'flicker' | 'expand' | 'rain' | 'drift' | 'spin' | 'crackle'
  particleType: 'none' | 'spark' | 'smoke' | 'flame' | 'frost' | 'lightning' | 'dust' | 'bubble' | 'shadow' | 'radiance' | 'blade' | 'vine' | 'insect'
  borderStyle: 'none' | 'solid' | 'dashed' | 'glow' | 'fire' | 'frost' | 'lightning'
  
  // Duration visual behavior
  instantAnimation: boolean  // flash and disappear
  persistentZone: boolean    // stays on map
  sustainedEffect: boolean   // lasts while concentration holds
  
  // Map interaction
  blocksVision: 'none' | 'light' | 'heavy' | 'magical_darkness'
  blocksMovement: boolean
  createsDifficultTerrain: boolean
  movesPerRound: number     // 0 for static
  
  // Sound
  castSound: string         // sound effect name
  sustainSound: string      // looping ambient sound while active
  
  // Token overlay (for buff/debuff)
  tokenEffect: 'none' | 'glow' | 'resize' | 'invisible' | 'blur' | 'morph'
  tokenIcon: string         // condition/buff icon to show
}
```

### 10.2 Seed Data Example

```json
{
  "spell": "Fireball",
  "vfx_data": {
    "targetType": "point",
    "aoeShape": "sphere",
    "aoeSize": 20,
    "aoeScaling": null,
    "primaryColor": "#FF4500",
    "secondaryColor": "#FFD700",
    "opacity": 0.7,
    "animation": "expand",
    "particleType": "flame",
    "borderStyle": "fire",
    "instantAnimation": true,
    "persistentZone": false,
    "sustainedEffect": false,
    "blocksVision": "none",
    "blocksMovement": false,
    "createsDifficultTerrain": false,
    "movesPerRound": 0,
    "castSound": "fireball_explosion",
    "sustainSound": null,
    "tokenEffect": "none",
    "tokenIcon": null
  }
}
```

```json
{
  "spell": "Fog Cloud",
  "vfx_data": {
    "targetType": "point",
    "aoeShape": "sphere",
    "aoeSize": 20,
    "aoeScaling": "+20ft per slot level above 1st",
    "primaryColor": "#DCDCDC",
    "secondaryColor": "#F5F5F5",
    "opacity": 0.8,
    "animation": "swirl",
    "particleType": "smoke",
    "borderStyle": "dashed",
    "instantAnimation": false,
    "persistentZone": true,
    "sustainedEffect": true,
    "blocksVision": "heavy",
    "blocksMovement": false,
    "createsDifficultTerrain": false,
    "movesPerRound": 0,
    "castSound": "fog_whoosh",
    "sustainSound": "ambient_fog",
    "tokenEffect": "none",
    "tokenIcon": null
  }
}
```

```json
{
  "spell": "Wall of Fire",
  "vfx_data": {
    "targetType": "area",
    "aoeShape": "wall",
    "aoeSize": 60,
    "aoeScaling": null,
    "primaryColor": "#FF6600",
    "secondaryColor": "#FF0000",
    "opacity": 0.9,
    "animation": "flicker",
    "particleType": "flame",
    "borderStyle": "fire",
    "instantAnimation": false,
    "persistentZone": true,
    "sustainedEffect": true,
    "blocksVision": "light",
    "blocksMovement": false,
    "createsDifficultTerrain": false,
    "movesPerRound": 0,
    "castSound": "fire_wall_ignite",
    "sustainSound": "fire_crackling",
    "tokenEffect": "none",
    "tokenIcon": null
  }
}
```

---

## 11. PixiJS Rendering Layers for Spell Effects

### 11.1 Updated Layer Stack

```
Map Canvas (PixiJS)
├── Layer 0: Background Image
├── Layer 1: Grid Overlay
├── Layer 2: Terrain Zones (difficult terrain, hazards)
├── Layer 3: Wall Segments (DM view)
├── Layer 4: Persistent Spell Zones (clouds, walls, damage zones)
├── Layer 5: Fog of War
├── Layer 6: Dynamic Lighting Mask
├── Layer 7: Vision-Blocking Spell Overlay (Fog Cloud, Darkness)
├── Layer 8: Token Layer
├── Layer 9: Token Overlays (HP bars, conditions, buffs, auras)
├── Layer 10: AoE Targeting Preview (semi-transparent)
├── Layer 11: Instant Spell Animations (Fireball explosion, beams)
├── Layer 12: Particle Systems (ongoing effects)
├── Layer 13: UI Overlay (measurements, pings, distance labels)
└── Layer 14: Floating Text (damage numbers, save results)
```

### 11.2 Performance Considerations for Spell Effects

- **Particle systems:** Limited to max 200 particles per zone to prevent lag
- **Animation frame rate:** Spell animations run at 30fps, map renders at 60fps
- **Culling:** Spell effects outside viewport are not rendered
- **Simplification at zoom:** At low zoom, spell zones show as flat colored areas instead of animated
- **GPU shaders:** Vision-blocking zones use mask shaders instead of per-pixel calculations
- **Cleanup:** Expired spell zones auto-removed from render pipeline
