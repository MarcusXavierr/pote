/**
 * What people usually pack in a Brazilian lunchbox, by the id of the food. Between foods that match a
 * search equally well, these come first, in this order (ADR-0009). So the order only matters between
 * foods that share a word, such as the two kinds of rice.
 */
export const COMMON_FOODS: readonly string[] = [
  // Starch
  "taco:3", // Arroz branco, cozido
  "taco:1", // Arroz integral, cozido
  "usda:20421", // Macarrão, cozido
  "taco:91", // Batata inglesa, cozida
  "taco:88", // Batata-doce, cozida
  "taco:129", // Mandioca, cozida
  "usda:11934", // Purê de batata
  "taco:53", // Pão francês
  // Beans
  "taco:561", // Feijão carioca, cozido
  "taco:567", // Feijão preto, cozido
  "taco:577", // Lentilha, cozida
  "usda:16057", // Grão-de-bico, cozido
  // Protein
  "taco:410", // Peito de frango sem pele, grelhado
  "taco:403", // Frango inteiro sem pele, assado
  "taco:413", // Sobrecoxa de frango sem pele, assada
  "taco:326", // Acém moído, cozido
  "taco:377", // Patinho sem gordura, grelhado
  "taco:346", // Contrafilé sem gordura, grelhado
  "taco:432", // Lombo de porco, assado
  "usda:15262", // Tilápia, assada
  "usda:15184", // Atum em água, escorrido
  "taco:488", // Ovo cozido
  "taco:490", // Ovo frito
  "usda:1132", // Ovo mexido
  // Vegetables
  "taco:100", // Brócolis, cozido
  "taco:109", // Cenoura, cozida
  "taco:116", // Couve, refogada
  "taco:64", // Abóbora cabotiá, cozida
  "taco:70", // Abobrinha italiana, cozida
  "taco:112", // Chuchu, cozido
  "taco:97", // Beterraba, cozida
  "usda:11053", // Vagem, cozida
  "taco:78", // Alface crespa, crua
  "taco:161", // Tomate salada, cru
  // Others
  "taco:260", // Azeite de oliva extra virgem
  "taco:272", // Óleo de soja
  "taco:182", // Banana-prata, crua
  "usda:1077", // Leite integral
  "taco:463", // Queijo muçarela
]
