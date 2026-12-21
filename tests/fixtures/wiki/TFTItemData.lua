-- <pre>
return {
  ["Bloodthirster"] = {
    ["Current"]	= {
      ["stats"] 		= {
      ["ad"] 			= 15,
      ["ap"] 			= 15,
      ["mr"] 			= 20,
      ["omnivamp"]	= 20,
      },
      ["pass"] 		= "Once per combat at {{as|50% health}}, gain a {{as|25% '''max''' Health}} Shield. After this effect triggers, gain {{as|15% Omnivamp}} for the rest of combat.",
      ["recipe"] 		= {"B. F. Sword", "Negatron Cloak"},
      },
  },
  ["Bramble Vest"] = {
    ["Current"]	= {
      ["stats"] 		= {
      ["armor"] 		= 50,
      },
      ["pass"] 		= {
      [1] = "Gain {{as|6% '''max''' health}}.",
      [2] = "Take 5% reduced damage from attacks. When struck by any attack, deal {{as|100 magic damage}} to all adjacent enemies. ''(Cooldown: {{fd|2}} seconds)''"
      },
      ["recipe"] 		= {"Chain Vest", "Chain Vest"},
      },
  },
  ["Guinsoo's Rageblade"] = {
    ["Current"]	= {
      ["stats"] 		= {
      ["ap"] 			= 10,
      ["as"] 			= 10,
      },
      ["pass"] 		= "Gain {{as|7% '''stacking''' Attack Speed}} every second.",
      ["recipe"] 		= {"Recurve Bow", "Needlessly Large Rod"},
      },
  },
  ["Infinity Edge"] = {
    ["Current"]	= {
      ["stats"]		= {
      ["ad"]			= 35,
      ["critchance"]	= 35,
      },
      ["pass"]		= "Gain {{tiptft|Precision}}.",
      ["recipe"]		= {"B. F. Sword", "Sparring Gloves"},
      },
  },
  ["Giant Slayer"] = {
    ["Current"]	= {
      ["stats"] 		= {
      ["ad"] 			= 15,
      ["ap"] 			= 15,
      ["as"] 			= 15,
      ["dmg_amp"]		= 15,
      },
      ["pass"] 		= "Gain 15% additional {{tiptft|Damage Amp}} against Tanks.",
      ["recipe"] 		= {"B. F. Sword", "Recurve Bow"},
      },
  },
  ["Last Whisper"] = {
    ["Current"]	= {
      ["stats"]		= {
      ["ad"]			= 15,
      ["as"]			= 20,
      ["critchance"]	= 20,
      },
      ["pass"]		= "Damage from attacks and Abilities damage 30% {{tiptft|Sunder|Sunders}} the target for 3 seconds. This effect does not stack.",
      ["recipe"]		= {"Recurve Bow", "Sparring Gloves"},
      },
  },
  ["Pentakill Emblem"] = {
    ["Current"] 		= {
      ["icon"]		= "Pentakill Emblem TFT item.png",
      ["unique"] 		= true,
      ["stats"] 		= {
      ["hp"]			= 250,
      ["ad"] 			= 15,
      ["ap"] 			= 15,
      },
      ["pass"] 		= "{{TFTEmblemDesc|Pentakill|19}}",
      ["recipe"] 		= {"B. F. Sword", "Spatula"},
      },
  },
  ["Jazz Emblem"] = {
    ["Current"] 	= {
      ["elusive"]		= true,
      ["icon"]		= "Jazz Emblem TFT item.png",
      ["unique"] 		= true,
      ["stats"] 		= {
      ["hp"]		= 100,
      ["as"]		= 10,
      },
      ["pass"] 		= "{{TFTEmblemDesc|Jazz|19}}",
      },
  },
  ["Rabadon's Deathcap"] = {
    ["Current"]	= {
      ["stats"]		= {
      ["ap"]			= 60,
      },
      ["pass"]		= "Gain {{as|15% '''additional''' Ability Power|AP}} from all sources.",
      ["recipe"]		= {"Needlessly Large Rod", "Needlessly Large Rod"},
      },
  },
  ["Spear of Shojin"] = {
    ["Current"]	= {
      ["stats"]		= {
      ["ad"]			= 18,
      ["ap"]			= 18,
      ["manaregen"]	= 1,
      },
      ["pass"]		= "Attacks grant {{as|5 '''bonus''' Mana}}.",
      ["recipe"]		= {"B. F. Sword", "Tear of the Goddess"},
      },
  },
  ["Sunfire Cape"] = {
    ["Current"]	= {
      ["unique"]		= true,
      ["stats"]		= {
      ["hp"]			= 150,
      ["armor"]		= 20,
      },
      ["pass"]		= {
      [1] = "Gain {{as|8% '''max''' health}}.",
      [2] = "Every 2 seconds, deal 1% {{tiptft|Burn}} and 33% {{tiptft|Wound}} to an enemy within 2 hexes for 10 seconds.<br><br>''Burn: Deals a percent of the target's max Health as true damage every second.''<br>''Wound: Reduces healing received.''",
      },
      ["recipe"]		= {"Chain Vest", "Giant's Belt"},
      },
  },
  ["Warmog's Armor"] = {
    ["Current"]	= {
      ["stats"]		= {
      ["hp"]			= 500,
      },
      ["pass"]		= "Gain {{as|18% '''max''' health}}.",
      ["recipe"]		= {"Giant's Belt", "Giant's Belt"},
      },
  },
  ["Radiant Crownguard"] = {
    ["Current"]	= {
      ["icon"]		= "Royal Crownshield TFT item.png",
      ["stats"] 		= {
      ["hp"] 			= 200,
      ["ap"] 			= 10,
      ["armor"]		= 20,
      },
      ["pass"] 		= {
      [1] = "{{sbc|Combat start:}} Gain a {{as|{{as|30%|radiant}} '''max''' Health}} Shield for 8 seconds.",
      [2] = "All healing and shielding applied to the holder is increased by 20%.",
      },
      ["radiant"]		= true,
      },
  },
  ["Frontman Emblem"] = {
    ["Current"]	= {
      ["icon"]		= "Frontman Emblem TFT item.png",
      ["unique"] 		= true,
      ["stats"] 		= {
      ["hp"]			= 200,
      },
      ["pass"] 		= "{{TFTEmblemDesc|Frontman|19}}<br>Every 5 seconds, the next attack deals {{as|12% of the '''holder's max''' {{tiptft|HP|{{as|Health}}}}}} as {{as|magic damage}}.",
      ["recipe"] 		= {"Frying Pan", "Giant's Belt"},
      },
  },
  ["Rock Emblem"] = {
    ["Current"] 		= {
      ["icon"]		= "Rock Emblem TFT item.png",
      ["unique"] 		= true,
      ["stats"] 		= {
      ["hp"]			= 250,
      ["as"]			= 15,
      ["critchance"]	= 20,
      },
      ["pass"] 		= "{{TFTEmblemDesc|Rock|19}}",
      ["recipe"] 		= {"Sparring Gloves", "Spatula"},
      },
  },
  ["Ionic Spark Emblem"] = {
    ["Current"]	= {
      ["icon"]		= "Ionic Spark Emblem TFT item.png",
      ["unique"] 		= true,
      ["stats"] 		= {
      ["armor"] 		= 20,
      ["mr"]			= 20,
      ["as"]			= 20,
      },
      ["pass"] 		= "{{TFTEmblemDesc|Ionic Spark|19}}",
      ["recipe"]		= {"Negatron Cloak", "Spatula"},
      },
  },
  ["Fishbones"] = {
    ["Current"]	= {
      ["icon"]		= "Fishbones TFT item.png",
      ["stats"]		= {
      ["ad"]			= 35,
      ["as"]			= 25,
      },
      ["pass"]		= "The holder's attacks target random enemies. Gain +2 {{tiptft|Range|Attack Range}}.",
      ["artifact"]	= true,
      },
  },
  ["B. F. Sword"] = {
    ["Current"]	= {
      ["stats"] 		= {
      ["ad"] 			= 10,
      },
      },
  },
  ["Tear of the Goddess"] = {
    ["Current"]	= {
      ["stats"] 		= {
      ["manaregen"]	= 1,
      },
      },
  },
  ["Prodigy Emblem"] = {
    ["Current"]	= {
      ["icon"]		= "Prodigy Emblem TFT item.png",
      ["unique"]		= true,
      ["stats"]		= {
      ["hp"]			= 150,
      ["manaregen"]	= 1,
      },
      ["pass"]		= "{{TFTEmblemDesc|Prodigy|19}}<br>On cast, gain {{as|1% '''max''' Health}} for every {{as|15 Mana}} spent.",
      ["recipe"] 		= {"Frying Pan", "Tear of the Goddess"},
      },
  },
}
