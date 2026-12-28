// Native inventory GFX; two unavailable special scrolls share the standard weapon enchantment icon.
(()=>{const byGfx={"592":"assets/interface/client-icons/592.png","690":"assets/interface/client-icons/690.png","694":"assets/interface/client-icons/694.png","2649":"assets/interface/client-icons/2649.png","2753":"assets/interface/client-icons/2753.png","2771":"assets/interface/client-icons/2771.png","2774":"assets/interface/client-icons/2774.png","2779":"assets/interface/client-icons/2779.png","2799":"assets/interface/client-icons/2799.png","2835":"assets/interface/client-icons/2835.png","2837":"assets/interface/client-icons/2837.png","2839":"assets/interface/client-icons/2839.png","2841":"assets/interface/client-icons/2841.png","3072":"assets/interface/client-icons/3072.png","3073":"assets/interface/client-icons/3073.png","3131":"assets/interface/client-icons/3131.png","3132":"assets/interface/client-icons/3132.png","3137":"assets/interface/client-icons/3137.png","3166":"assets/interface/client-icons/3166.png","3215":"assets/interface/client-icons/3215.png","3238":"assets/interface/client-icons/3238.png","3344":"assets/interface/client-icons/3344.png","3521":"assets/interface/client-icons/3521.png","3524":"assets/interface/client-icons/3524.png","3526":"assets/interface/client-icons/3526.png","3530":"assets/interface/client-icons/3530.png","3532":"assets/interface/client-icons/3532.png","3534":"assets/interface/client-icons/3534.png","3552":"assets/interface/client-icons/3552.png","3553":"assets/interface/client-icons/3553.png","3554":"assets/interface/client-icons/3554.png","3555":"assets/interface/client-icons/3555.png","3556":"assets/interface/client-icons/3556.png","3618":"assets/interface/client-icons/3618.png","3713":"assets/interface/client-icons/3713.png","3717":"assets/interface/client-icons/3717.png","3739":"assets/interface/client-icons/3739.png","3741":"assets/interface/client-icons/3741.png","3766":"assets/interface/client-icons/3766.png","3770":"assets/interface/client-icons/3770.png","3773":"assets/interface/client-icons/3773.png","3847":"assets/interface/client-icons/3847.png","3853":"assets/interface/client-icons/3853.png","3855":"assets/interface/client-icons/3855.png","3857":"assets/interface/client-icons/3857.png","3859":"assets/interface/client-icons/3859.png","3861":"assets/interface/client-icons/3861.png","3917":"assets/interface/client-icons/3917.png","3978":"assets/interface/client-icons/3978.png","3993":"assets/interface/client-icons/3993.png","3995":"assets/interface/client-icons/3995.png","4001":"assets/interface/client-icons/4001.png","4014":"assets/interface/client-icons/4014.png","4029":"assets/interface/client-icons/4029.png","4031":"assets/interface/client-icons/4031.png","4074":"assets/interface/client-icons/4074.png","4076":"assets/interface/client-icons/4076.png","4102":"assets/interface/client-icons/4102.png","4181":"assets/interface/client-icons/4181.png","4187":"assets/interface/client-icons/4187.png","4319":"assets/interface/client-icons/4319.png","4321":"assets/interface/client-icons/4321.png","4323":"assets/interface/client-icons/4323.png","4678":"assets/interface/client-icons/4678.png","4697":"assets/interface/client-icons/4697.png","4699":"assets/interface/client-icons/4699.png","4901":"assets/interface/client-icons/4901.png","4954":"assets/interface/client-icons/4954.png","5057":"assets/interface/client-icons/5057.png","5123":"assets/interface/client-icons/5123.png","5125":"assets/interface/client-icons/5125.png","5333":"assets/interface/client-icons/5333.png","5343":"assets/interface/client-icons/5343.png","5449":"assets/interface/client-icons/5449.png","5451":"assets/interface/client-icons/5451.png","5453":"assets/interface/client-icons/5453.png","5456":"assets/interface/client-icons/5456.png","5486":"assets/interface/client-icons/5486.png","5522":"assets/interface/client-icons/5522.png","5523":"assets/interface/client-icons/5523.png","5524":"assets/interface/client-icons/5524.png","5525":"assets/interface/client-icons/5525.png","5592":"assets/interface/client-icons/5592.png","5593":"assets/interface/client-icons/5593.png","5594":"assets/interface/client-icons/5594.png","5595":"assets/interface/client-icons/5595.png","5599":"assets/interface/client-icons/5599.png","5642":"assets/interface/client-icons/5642.png","5643":"assets/interface/client-icons/5643.png","5644":"assets/interface/client-icons/5644.png","5666":"assets/interface/client-icons/5666.png","5668":"assets/interface/client-icons/5668.png","5670":"assets/interface/client-icons/5670.png","5704":"assets/interface/client-icons/5704.png","5714":"assets/interface/client-icons/5714.png","5756":"assets/interface/client-icons/5756.png","5758":"assets/interface/client-icons/5758.png","5761":"assets/interface/client-icons/5761.png","5762":"assets/interface/client-icons/5762.png","5783":"assets/interface/client-icons/5783.png","5803":"assets/interface/client-icons/5803.png","5808":"assets/interface/client-icons/5808.png","5826":"assets/interface/client-icons/5826.png","5828":"assets/interface/client-icons/5828.png","5866":"assets/interface/client-icons/5866.png","5868":"assets/interface/client-icons/5868.png","5870":"assets/interface/client-icons/5870.png","5872":"assets/interface/client-icons/5872.png","5874":"assets/interface/client-icons/5874.png","5876":"assets/interface/client-icons/5876.png","5882":"assets/interface/client-icons/5882.png","5886":"assets/interface/client-icons/5886.png","5888":"assets/interface/client-icons/5888.png","5890":"assets/interface/client-icons/5890.png","5892":"assets/interface/client-icons/5892.png","5966":"assets/interface/client-icons/5966.png","5967":"assets/interface/client-icons/5967.png","5968":"assets/interface/client-icons/5968.png","5969":"assets/interface/client-icons/5969.png","5975":"assets/interface/client-icons/5975.png","5981":"assets/interface/client-icons/5981.png","5982":"assets/interface/client-icons/5982.png","6004":"assets/interface/client-icons/6004.png","6005":"assets/interface/client-icons/6005.png","6006":"assets/interface/client-icons/6006.png","6007":"assets/interface/client-icons/6007.png","6008":"assets/interface/client-icons/6008.png","6009":"assets/interface/client-icons/6009.png","6010":"assets/interface/client-icons/6010.png","6011":"assets/interface/client-icons/6011.png","6012":"assets/interface/client-icons/6012.png","6013":"assets/interface/client-icons/6013.png","6014":"assets/interface/client-icons/6014.png","6015":"assets/interface/client-icons/6015.png","6016":"assets/interface/client-icons/6016.png","6017":"assets/interface/client-icons/6017.png","6018":"assets/interface/client-icons/6018.png","6019":"assets/interface/client-icons/6019.png","6020":"assets/interface/client-icons/6020.png","6021":"assets/interface/client-icons/6021.png","6022":"assets/interface/client-icons/6022.png","6023":"assets/interface/client-icons/6023.png","6024":"assets/interface/client-icons/6024.png","6025":"assets/interface/client-icons/6025.png","6026":"assets/interface/client-icons/6026.png","6027":"assets/interface/client-icons/6027.png","6028":"assets/interface/client-icons/6028.png","6029":"assets/interface/client-icons/6029.png","6030":"assets/interface/client-icons/6030.png","6031":"assets/interface/client-icons/6031.png","6032":"assets/interface/client-icons/6032.png","6033":"assets/interface/client-icons/6033.png","6034":"assets/interface/client-icons/6034.png","6035":"assets/interface/client-icons/6035.png","6036":"assets/interface/client-icons/6036.png","6037":"assets/interface/client-icons/6037.png","6038":"assets/interface/client-icons/6038.png","6039":"assets/interface/client-icons/6039.png","6040":"assets/interface/client-icons/6040.png","6041":"assets/interface/client-icons/6041.png","6042":"assets/interface/client-icons/6042.png","6045":"assets/interface/client-icons/6045.png","6046":"assets/interface/client-icons/6046.png","6047":"assets/interface/client-icons/6047.png","6048":"assets/interface/client-icons/6048.png","6049":"assets/interface/client-icons/6049.png","6058":"assets/interface/client-icons/6058.png","6059":"assets/interface/client-icons/6059.png","6062":"assets/interface/client-icons/6062.png","6103":"assets/interface/client-icons/6103.png","6105":"assets/interface/client-icons/6105.png","6108":"assets/interface/client-icons/6108.png","6111":"assets/interface/client-icons/6111.png","6132":"assets/interface/client-icons/6132.png","6214":"assets/interface/client-icons/6214.png","6216":"assets/interface/client-icons/6216.png","6217":"assets/interface/client-icons/6217.png","6218":"assets/interface/client-icons/6218.png","6219":"assets/interface/client-icons/6219.png","6220":"assets/interface/client-icons/6220.png","6222":"assets/interface/client-icons/6222.png","6225":"assets/interface/client-icons/6225.png","6229":"assets/interface/client-icons/6229.png","6231":"assets/interface/client-icons/6231.png","6233":"assets/interface/client-icons/6233.png","6235":"assets/interface/client-icons/6235.png","6237":"assets/interface/client-icons/6237.png","6239":"assets/interface/client-icons/6239.png","6241":"assets/interface/client-icons/6241.png","6264":"assets/interface/client-icons/6264.png","6266":"assets/interface/client-icons/6266.png","6268":"assets/interface/client-icons/6268.png","6274":"assets/interface/client-icons/6274.png","6276":"assets/interface/client-icons/6276.png","6278":"assets/interface/client-icons/6278.png","6280":"assets/interface/client-icons/6280.png","6427":"assets/interface/client-icons/6427.png","6486":"assets/interface/client-icons/6486.png","6488":"assets/interface/client-icons/6488.png","6560":"assets/interface/client-icons/6560.png","6562":"assets/interface/client-icons/6562.png","6607":"assets/interface/client-icons/6607.png","6609":"assets/interface/client-icons/6609.png","6625":"assets/interface/client-icons/6625.png","6700":"assets/interface/client-icons/6700.png","6701":"assets/interface/client-icons/6701.png","6702":"assets/interface/client-icons/6702.png","6703":"assets/interface/client-icons/6703.png","6704":"assets/interface/client-icons/6704.png","6705":"assets/interface/client-icons/6705.png","6706":"assets/interface/client-icons/6706.png","6707":"assets/interface/client-icons/6707.png","6708":"assets/interface/client-icons/6708.png","6718":"assets/interface/client-icons/6718.png","6719":"assets/interface/client-icons/6719.png","6720":"assets/interface/client-icons/6720.png","6721":"assets/interface/client-icons/6721.png","6722":"assets/interface/client-icons/6722.png","6723":"assets/interface/client-icons/6723.png","6724":"assets/interface/client-icons/6724.png","6725":"assets/interface/client-icons/6725.png","6726":"assets/interface/client-icons/6726.png","6727":"assets/interface/client-icons/6727.png","6730":"assets/interface/client-icons/6730.png","6732":"assets/interface/client-icons/6732.png","6734":"assets/interface/client-icons/6734.png","6830":"assets/interface/client-icons/6830.png","6916":"assets/interface/client-icons/6916.png","6918":"assets/interface/client-icons/6918.png","6920":"assets/interface/client-icons/6920.png","6922":"assets/interface/client-icons/6922.png","6924":"assets/interface/client-icons/6924.png","6926":"assets/interface/client-icons/6926.png","6928":"assets/interface/client-icons/6928.png","6930":"assets/interface/client-icons/6930.png","6932":"assets/interface/client-icons/6932.png","6975":"assets/interface/client-icons/6975.png","6977":"assets/interface/client-icons/6977.png","6979":"assets/interface/client-icons/6979.png","6981":"assets/interface/client-icons/6981.png","7090":"assets/interface/client-icons/7090.png","7194":"assets/interface/client-icons/7194.png","7199":"assets/interface/client-icons/7199.png","7203":"assets/interface/client-icons/7203.png","7205":"assets/interface/client-icons/7205.png","7209":"assets/interface/client-icons/7209.png","7211":"assets/interface/client-icons/7211.png","7213":"assets/interface/client-icons/7213.png","7215":"assets/interface/client-icons/7215.png","7217":"assets/interface/client-icons/7217.png","7251":"assets/interface/client-icons/7251.png","7253":"assets/interface/client-icons/7253.png","7326":"assets/interface/client-icons/7326.png","7331":"assets/interface/client-icons/7331.png","7332":"assets/interface/client-icons/7332.png","7333":"assets/interface/client-icons/7333.png","7334":"assets/interface/client-icons/7334.png","7337":"assets/interface/client-icons/7337.png","7338":"assets/interface/client-icons/7338.png","7339":"assets/interface/client-icons/7339.png","7340":"assets/interface/client-icons/7340.png","7352":"assets/interface/client-icons/7352.png","7354":"assets/interface/client-icons/7354.png","7356":"assets/interface/client-icons/7356.png","7358":"assets/interface/client-icons/7358.png","7468":"assets/interface/client-icons/7468.png","7490":"assets/interface/client-icons/7490.png","7554":"assets/interface/client-icons/7554.png","7673":"assets/interface/client-icons/7673.png","7685":"assets/interface/client-icons/7685.png","7779":"assets/interface/client-icons/7779.png","7781":"assets/interface/client-icons/7781.png","7785":"assets/interface/client-icons/7785.png","7791":"assets/interface/client-icons/7791.png","7793":"assets/interface/client-icons/7793.png","7797":"assets/interface/client-icons/7797.png","8195":"assets/interface/client-icons/8195.png","8197":"assets/interface/client-icons/8197.png","8199":"assets/interface/client-icons/8199.png","8201":"assets/interface/client-icons/8201.png","8335":"assets/interface/client-icons/8335.png","8519":"assets/interface/client-icons/8519.png","8573":"assets/interface/client-icons/8573.png","8575":"assets/interface/client-icons/8575.png","8577":"assets/interface/client-icons/8577.png","8647":"assets/interface/client-icons/8647.png","8730":"assets/interface/client-icons/8730.png","9137":"assets/interface/client-icons/9137.png","9138":"assets/interface/client-icons/9138.png","15001":"assets/interface/client-icons/15001.png","15002":"assets/interface/client-icons/15002.png","15003":"assets/interface/client-icons/15003.png","15008":"assets/interface/client-icons/15008.png","15010":"assets/interface/client-icons/15010.png","15011":"assets/interface/client-icons/15011.png","15012":"assets/interface/client-icons/15012.png","15013":"assets/interface/client-icons/15013.png","15014":"assets/interface/client-icons/15014.png","15015":"assets/interface/client-icons/15015.png","15016":"assets/interface/client-icons/15016.png","15017":"assets/interface/client-icons/15017.png","15018":"assets/interface/client-icons/15018.png","15019":"assets/interface/client-icons/15019.png","15020":"assets/interface/client-icons/15020.png","15021":"assets/interface/client-icons/15021.png","15022":"assets/interface/client-icons/15022.png","15023":"assets/interface/client-icons/15023.png","15024":"assets/interface/client-icons/15024.png","15025":"assets/interface/client-icons/15025.png","15026":"assets/interface/client-icons/15026.png","15027":"assets/interface/client-icons/15027.png","15028":"assets/interface/client-icons/15028.png","15029":"assets/interface/client-icons/15029.png","15030":"assets/interface/client-icons/15030.png","15031":"assets/interface/client-icons/15031.png","15036":"assets/interface/client-icons/15036.png","15037":"assets/interface/client-icons/15037.png","15038":"assets/interface/client-icons/15038.png","15039":"assets/interface/client-icons/15039.png","15040":"assets/interface/client-icons/15040.png","15041":"assets/interface/client-icons/15041.png","15042":"assets/interface/client-icons/15042.png","15043":"assets/interface/client-icons/15043.png","15044":"assets/interface/client-icons/15044.png","15045":"assets/interface/client-icons/15045.png","15046":"assets/interface/client-icons/15046.png","15047":"assets/interface/client-icons/15047.png","15048":"assets/interface/client-icons/15048.png","15049":"assets/interface/client-icons/15049.png","15050":"assets/interface/client-icons/15050.png","15051":"assets/interface/client-icons/15051.png","15052":"assets/interface/client-icons/15052.png","15053":"assets/interface/client-icons/15053.png","15054":"assets/interface/client-icons/15054.png","15055":"assets/interface/client-icons/15055.png"};for(const item of INTERFACE_CATALOG.items){if(!item.icon&&byGfx[item.gfx])item.icon=byGfx[item.gfx];if(!item.icon&&[44119,44120].includes(item.id))item.icon="assets/interface/items/etcitem-467.png";}})();

// User reference: classic teleport (473) and return-home (474) scroll artwork.
(()=>{for(const item of INTERFACE_CATALOG.items){const handler=ITEM_USE_RULES.definitions[item.kind+":"+item.id]?.handler;if(handler==="teleport.Move_Reel")item.icon="assets/interface/items/etcitem-473.png";else if(handler==="teleport.GoHome_Reel")item.icon="assets/interface/client-icons/474.png";}})();

// Native client inventory icon for 羊男的硬幣.
for(const item of INTERFACE_CATALOG.items)if(item.gfx===6833&&!item.icon)item.icon="assets/interface/client-icons/6833.png";
// Native client inventory icon for 羊男的寶箱.
for(const item of INTERFACE_CATALOG.items)if(item.id===86004&&!item.icon)item.icon="assets/interface/client-icons/5792.png";

// User-provided clan teleport scroll artwork (2026-11-14).
for(const item of INTERFACE_CATALOG.items)if(item.kind==="etcitem"&&item.id===40124)item.icon="assets/interface/items/clan-teleport-scroll-v2.jpg";

// User-approved black reagent bottle illustration (2026-11-16); do not replace shared GFX 1161.
for(const item of INTERFACE_CATALOG.items)if(item.kind==="etcitem"&&item.id===49015)item.icon="assets/interface/items/black-mithril-solution-v2.png";

// Experience potion tiers without shipped native artwork use the existing experience potion bottle.
for(const item of INTERFACE_CATALOG.items)if(item.kind==="etcitem"&&!item.icon&&/經驗.*藥水/.test(item.name))item.icon="assets/interface/items/etcitem-1032.png";

// 缺少專用素材的惡元素武器，以相同武器類型的惡魔系列圖示補齊。
(()=>{
 const icons={350:1720,351:1719,352:1240,353:1721};
 for(const item of INTERFACE_CATALOG.items){
  if(item.kind==='weapon'&&!item.icon&&Object.hasOwn(icons,item.id))item.icon='assets/interface/items/weapon-'+icons[item.id]+'.png';
 }
})();

// 使用玩家提供的古老寶箱圖示。
for(const item of INTERFACE_CATALOG.items)if(item.kind==="etcitem"&&item.id===39185)item.icon="assets/interface/items/ancient-chest-transparent.png";

// 依武器原始圖像編號套用客戶端背包圖示。
{
 const weaponGfx = new Set([
  294, 1350, 3133, 3135, 3139, 3141, 3143, 3145, 3146, 3152, 3172, 3176,
  3178, 3213, 3216, 3259, 3261, 3265, 3269, 3271, 3303, 3324, 3330, 3528,
  3709, 3711, 3715, 3719, 3759, 3761, 3931, 3935, 3937, 4681, 4683, 4685,
  4687, 4693, 5200, 5202, 5204, 5206, 5208, 5436, 5438, 5740, 5744, 5746,
  5748, 5750, 5752, 5754, 5789, 6115, 6127, 6152, 6154, 6163, 6479, 6480,
  6512, 6513, 6517, 6797, 7201, 7548, 7550, 7564, 7566, 7568, 7590, 7594,
  7600, 10120
 ]);
 for(const item of INTERFACE_CATALOG.items){
  if(item.kind==='weapon'&&!item.icon&&weaponGfx.has(item.gfx))item.icon='assets/interface/client-icons/'+item.gfx+'.png';
 }
}

// 依防具與飾品原始圖像編號套用客戶端背包圖示。
{
 const armorGfx = new Set([
  712, 866, 2041, 2043, 2044, 2281, 2328, 2645, 2670, 2671, 2673, 2675,
  2768, 2777, 2780, 2781, 2782, 2783, 2785, 2786, 2787, 2788, 2789, 2790,
  2791, 2796, 2798, 2800, 2801, 2805, 2806, 2808, 2809, 2810, 2812, 2813,
  2814, 2843, 2845, 2847, 2849, 2851, 2853, 2855, 2857, 2861, 2863, 2865,
  3292, 3364, 3512, 3514, 3516, 3518, 3755, 4689, 4690, 4691, 4707, 4708,
  4795, 4797, 4799, 4803, 4805, 4996, 5136, 5144, 5146, 5148, 5235, 5236,
  5237, 5238, 5239, 5567, 5618, 5620, 5622, 5653, 5673, 5706, 5708, 5710,
  5712, 5768, 5903, 5911, 5958, 5960, 5962, 5964, 6074, 6076, 6078, 6080,
  6130, 6459, 6465, 6548, 6550, 6552, 6554, 6556, 6770, 6778, 6784, 7250,
  7252, 7382, 7469, 7473, 7475, 7488, 7500, 7504, 7506, 7760, 7762, 7873,
  7874, 7875, 7876, 8579, 8581, 8583
 ]);
 for(const item of INTERFACE_CATALOG.items){
  if(item.kind==='armor'&&!item.icon&&armorGfx.has(item.gfx))item.icon='assets/interface/client-icons/'+item.gfx+'.png';
 }
}

// 其他道具優先採用原始客戶端圖示，缺少原圖時採用同名裝備或相近類型。
{
 const nativeGfx = new Set([
  0, 217, 233, 323, 512, 515, 525, 537, 1173, 1174, 1180, 1185, 1247, 1417,
  1479, 1543, 1550, 1700, 1704, 1706, 1708, 1712, 1851, 1960, 2090, 2144, 2260, 2336,
  2352, 2473, 2491, 2798, 2950, 2976, 2981, 3120, 3146, 3160, 3232, 3263, 3281, 3285,
  3286, 3293, 3298, 3308, 3310, 3316, 3318, 3476, 3477, 3478, 3479, 3480, 3483, 3486,
  3565, 3580, 3582, 3585, 3611, 3614, 3635, 3638, 3679, 3743, 3744, 3748, 3749, 3750,
  3751, 3752, 3753, 3772, 3775, 3792, 3890, 3902, 3905, 3913, 3926, 3944, 3948, 3968,
  3969, 4036, 4037, 4038, 4039, 4069, 4071, 4073, 4104, 4106, 4108, 4183, 4185, 4186,
  4189, 4471, 4679, 4701, 4714, 4772, 4773, 4774, 4775, 4777, 4779, 4816, 4827, 4900,
  4936, 4944, 4955, 4956, 4958, 4978, 5103, 5169, 5170, 5171, 5172, 5173, 5174, 5190,
  5191, 5192, 5193, 5210, 5212, 5216, 5218, 5232, 5233, 5234, 5428, 5429, 5430, 5432,
  5440, 5442, 5444, 5446, 5455, 5467, 5510, 5514, 5516, 5521, 5600, 5601, 5624, 5626,
  5630, 5646, 5655, 5660, 5667, 5676, 5690, 5691, 5697, 5698, 5699, 5700, 5723, 5724,
  5725, 5726, 5737, 5764, 5766, 5782, 5792, 5801, 5833, 5843, 5897, 5899, 5901, 5916,
  5974, 5976, 5992, 5994, 5996, 5998, 6000, 6069, 6072, 6083, 6085, 6089, 6117, 6123,
  6134, 6180, 6188, 6191, 6209, 6227, 6246, 6293, 6295, 6296, 6299, 6458, 6501, 6523,
  6525, 6527, 6530, 6605, 6639, 6666, 6668, 6672, 6674, 6709, 6710, 6711, 6712, 6713,
  6714, 6715, 6716, 6717, 6729, 6736, 6742, 6743, 6744, 6745, 6746, 6747, 6748, 6749,
  6750, 6751, 6769, 6778, 6786, 6834, 6836, 6858, 6944, 6963, 6965, 6969, 6973, 6989,
  6990, 7196, 7232, 7241, 7267, 7271, 7273, 7275, 7289, 7291, 7328, 7330, 7336, 7342,
  7347, 7350, 7351, 7410, 7607, 7681, 7698, 7757, 7762, 7838, 7905, 7907, 7909, 7911,
  8002, 8004, 8005, 8006, 8007, 8011, 8012, 8014, 8015, 8016, 8018, 8022, 8026, 8035,
  8039, 8041, 8042, 8043, 8044, 8045, 8048, 8050, 8052, 8053, 8054, 8055, 8082, 8083,
  8084, 8085, 8086, 8087, 8088, 8361, 8365, 8367, 8645, 8661, 8828, 8875, 8942, 8945,
  8947, 8949, 8966, 9004, 9006, 9014, 9077, 9140, 9149, 9170, 9601, 9602, 9603, 9604,
  9605, 15000, 15004, 15005, 15006, 15007, 15009, 15032, 15033, 15034, 15035, 15056, 15057, 15058,
  15060, 15061, 15062, 15063, 16528
 ]);
 const fallback = {
  41215: "assets/interface/items/weapon-325.png",
  44132: "assets/interface/client-icons/2275.png",
  44133: "assets/interface/client-icons/2275.png",
  44190: "assets/interface/client-icons/6990.png",
  44191: "assets/interface/client-icons/6989.png",
  56069: "assets/interface/items/etcitem-59.png",
  56090: "assets/interface/client-icons/5525.png",
  56091: "assets/interface/client-icons/6025.png",
  56093: "assets/interface/client-icons/7346.png",
  56094: "assets/interface/items/etcitem-242.png",
  56095: "assets/interface/items/etcitem-245.png",
  56096: "assets/interface/items/etcitem-239.png",
  56097: "assets/interface/items/etcitem-1928.png",
  56328: "assets/interface/client-icons/3562.png",
  56329: "assets/interface/client-icons/998.png",
  80400: "assets/interface/items/etcitem-2183.png",
  80401: "assets/interface/items/etcitem-2183.png",
  80402: "assets/interface/items/etcitem-2183.png",
  80403: "assets/interface/items/etcitem-2183.png",
  80404: "assets/interface/items/etcitem-2183.png",
  80405: "assets/interface/items/etcitem-2183.png",
  300403: "assets/interface/client-icons/5516.png",
  300404: "assets/interface/client-icons/3072.png",
  300500: "assets/interface/items/weapon-293.png",
  300507: "assets/interface/client-icons/712.png",
  300511: "assets/interface/items/weapon-1240.png",
  300512: "assets/interface/items/armor-1231.png",
  300514: "assets/interface/items/armor-1233.png",
  300518: "assets/interface/client-icons/1260.png",
  300519: "assets/interface/items/weapon-1259.png",
  300520: "assets/interface/client-icons/7873.png",
  300521: "assets/interface/client-icons/7874.png",
  300522: "assets/interface/client-icons/7875.png",
  300523: "assets/interface/client-icons/7876.png",
  300526: "assets/interface/items/armor-1229.png",
  300528: "assets/interface/client-icons/6778.png",
  300532: "assets/interface/client-icons/7760.png",
  300543: "assets/interface/client-icons/2041.png",
  300545: "assets/interface/items/weapon-293.png",
  300547: "assets/interface/client-icons/2805.png",
  300549: "assets/interface/client-icons/5343.png",
  300550: "assets/interface/client-icons/7488.png",
  300551: "assets/interface/client-icons/1252.png",
  300552: "assets/interface/client-icons/1253.png",
  300553: "assets/interface/items/armor-1248.png",
  300554: "assets/interface/items/armor-1249.png",
  300558: "assets/interface/items/armor-1518.png",
  300563: "assets/interface/client-icons/1291.png",
  300564: "assets/interface/client-icons/1289.png",
  300565: "assets/interface/client-icons/1290.png",
  350080: "assets/interface/client-icons/3727.png",
  350533: "assets/interface/client-icons/614.png",
  350538: "assets/interface/client-icons/1397.png"
 };
 for(const item of INTERFACE_CATALOG.items){
  if(item.kind!=='etcitem'||item.icon)continue;
  if(nativeGfx.has(item.gfx))item.icon='assets/interface/client-icons/'+item.gfx+'.png';
  else if(fallback[item.id])item.icon=fallback[item.id];
 }
}
