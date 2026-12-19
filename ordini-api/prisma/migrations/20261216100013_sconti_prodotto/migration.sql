-- AlterTable
ALTER TABLE `prodotto` ADD COLUMN `sconto_al` DATE NULL,
    ADD COLUMN `sconto_dal` DATE NULL,
    ADD COLUMN `sconto_tipo` ENUM('prezzo', 'percentuale') NULL,
    ADD COLUMN `sconto_valore` DECIMAL(10, 2) NULL;

-- AlterTable
ALTER TABLE `riga_ordine` ADD COLUMN `prezzo_listino` DECIMAL(10, 2) NULL;
