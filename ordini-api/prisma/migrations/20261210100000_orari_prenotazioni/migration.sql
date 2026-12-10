-- CreateTable
CREATE TABLE `impostazioni_prenotazioni` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `intervallo_minuti` SMALLINT NOT NULL DEFAULT 15,
    `anticipo_minimo_minuti` SMALLINT NOT NULL DEFAULT 30,
    `giorni_anticipo` SMALLINT NOT NULL DEFAULT 7,
    `aggiornato_il` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `orario_settimanale` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `giorno_settimana` TINYINT NOT NULL,
    `nome` VARCHAR(50) NOT NULL,
    `primo_arrivo` SMALLINT NOT NULL,
    `ultimo_arrivo` SMALLINT NOT NULL,
    `intervallo_minuti` SMALLINT NULL,

    UNIQUE INDEX `orario_settimanale_giorno_settimana_primo_arrivo_key`(`giorno_settimana`, `primo_arrivo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `eccezione_prenotazione` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `data_da` DATE NOT NULL,
    `data_a` DATE NOT NULL,
    `etichetta` VARCHAR(100) NOT NULL,
    `creato_il` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `aggiornato_il` DATETIME(3) NOT NULL,

    INDEX `eccezione_prenotazione_data_da_data_a_idx`(`data_da`, `data_a`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `eccezione_turno` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `eccezione_id` BIGINT NOT NULL,
    `nome` VARCHAR(50) NOT NULL,
    `primo_arrivo` SMALLINT NOT NULL,
    `ultimo_arrivo` SMALLINT NOT NULL,
    `intervallo_minuti` SMALLINT NULL,

    INDEX `eccezione_turno_eccezione_id_idx`(`eccezione_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `eccezione_turno` ADD CONSTRAINT `eccezione_turno_eccezione_id_fkey` FOREIGN KEY (`eccezione_id`) REFERENCES `eccezione_prenotazione`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- Dati iniziali: impostazioni con i valori di prima (intervallo 15', anticipo 30', 7 giorni)
INSERT INTO `impostazioni_prenotazioni` (`id`, `intervallo_minuti`, `anticipo_minimo_minuti`, `giorni_anticipo`, `aggiornato_il`)
VALUES (1, 15, 30, 7, CURRENT_TIMESTAMP(3));

-- Dati iniziali: la settimana com'era in site.ts (orderHours + reservationHours.lastArrival).
-- Orari in minuti dalla mezzanotte. Primo arrivo = apertura del turno; ultimo arrivo = 16:00 a pranzo
-- e 23:00 a cena, ma mai oltre la chiusura. Lunedì e mercoledì solo cena.
INSERT INTO `orario_settimanale` (`giorno_settimana`, `nome`, `primo_arrivo`, `ultimo_arrivo`) VALUES
  (0, 'Pranzo', 720, 870),   -- dom 12:00-14:30
  (0, 'Cena', 1050, 1380),   -- dom 17:30-23:00
  (1, 'Cena', 1050, 1380),   -- lun
  (2, 'Pranzo', 720, 960),   -- mar 12:00-16:00 (apre fino alle 17:00)
  (2, 'Cena', 1050, 1380),   -- mar
  (3, 'Cena', 1050, 1380),   -- mer
  (4, 'Pranzo', 720, 930),   -- gio 12:00-15:30
  (4, 'Cena', 1110, 1380),   -- gio 18:30-23:00 (chiude 23:30)
  (5, 'Pranzo', 720, 900),   -- ven 12:00-15:00
  (5, 'Cena', 1050, 1380),   -- ven
  (6, 'Pranzo', 720, 900),   -- sab 12:00-15:00
  (6, 'Cena', 1050, 1380);   -- sab (chiude all'1:00)
