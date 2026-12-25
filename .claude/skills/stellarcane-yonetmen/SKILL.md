---
name: stellarcane-yonetmen
description: Stellarcane uzay videosunun sahnelerini planlarken, seçerken ya da tekrarları düzeltirken kullan. Sahne türü, kamera, ekran yazısı, ışık, ses ve tekrar kuralları.
---
# Stellarcane yönetmen kuralları
Amaç: her sahne bir şey anlatsın, hiçbiri öncekinin kopyası gibi durmasın.

## 1. Sahneyi cümle seçer
| Cümle ne yapıyor? | Sahne |
|---|---|
| Duygu, merak, soru | kişi ve gökyüzü: `shore` (`view`: side, high, near), `hill`, `hillclose`, `camp` |
| İki boyutu karşılaştırıyor | `compare`, `pull`, `swallow` |
| Belirsizlik ya da birden çok ölçüm | `gauge` (yalnızca kaynağı olan sayılar; varsayım "?" görünür) |
| Uzaklık yanılgısı | `sight` |
| Yer ya da yolculuk | `galaxy`, `starflight`, `dive` |
| Yıldızın içi, denge | `cutaway` |
| Renk, parlaklık, yıldızın yaşamı | `hrd` (gerçek yıldız verisi) |
| Kenar, gazın incelmesi | `edge`, `profile`, `cloud` |
| Büyüklük hissi, geçiş | `eclipse`, `limb`, `jet` |
| Gerçek dünya, gözlemevi, deney | `clip` ya da ESO/NASA fotoğrafı |

## 2. Tekrar
- Aynı kompozisyon bir bölümde en çok 3 kez, aralarında en az 3 sahne. İstisna: aynı grafiğin hemen devamı.
- Art arda iki sahnede ölçek değişsin: çok geniş → orta → yakın → grafik.
- Bir yıldızı üçüncü kez gösteriyorsan açı, ışık ya da anlatım biçimi değişsin.
- `resim` çalışınca kartta "Tekrar kontrolü" çıkar; %12'nin üstü düzeltilmeden onaya gitmez.

## 3. Kamera
- Her sahnede tek hareket ve tek neden: yaklaşma = önem, uzaklaşma = büyüklük, yükselme = sonuç, yana kayma = karşılaştırma.
- Bir sahne nasıl bitiyorsa sonraki o yönde başlasın; art arda ters yön kullanma.
- Konu kareye değsin ya da bilerek taşsın; boşlukta küçük durmasın.

## 4. Ekran yazısı
- Söz söylenirken çıksın (`said("kelime")`), erken çıkmasın. En çok 2 fikir, 6 kelime.
- Beyaz = ad, altın = sonuç, mavi/kırmızı = sıcak/soğuk, gri = eksen. Aynı bilgiyi hem kartta hem grafikte yazma.
- Dikeyde yazılar altyazının üstünde kalsın (y < 1390).

## 5. Işık ve ses
- Tek baskın ışık kaynağı. Siyah tamamen boş kalmasın: seyrek yıldız ve hafif gaz.
- Ses olayı görüntüdeki olaya bağlı olsun; uzayda "patlama" yerine alçak uğultu.

## 6. Doğruluk
- Sayı yalnızca `sources.md` içinden. Hesap `OUR CALCULATION`, varsayım `WHAT IF`, çizim `ILLUSTRATION`.

Fikir kaynakları (metin kopyalanmadı): EL4CTEO/blender-skills, heygen-com/hyperframes (motion-doctrine), scottstts/Threejs-Awesome-Graphics-Agent-Skills, calesthio/OpenMontage, Moh4696/cinematic-skill.
