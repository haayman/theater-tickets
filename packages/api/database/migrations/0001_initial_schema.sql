-- Het schema van vóór de migraties: tabellen, de procedure update_counts en de
-- triggers die de tellingen per uitvoering bijwerken. Een bestaande database heeft
-- dit al; daar noteert de runner deze migratie alleen (zie runMigrations.ts).


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `logs` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `message` text NOT NULL,
  `source_code` text NOT NULL,
  `reservering_id` char(36) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `logs_reserveringid_foreign` (`reservering_id`),
  CONSTRAINT `logs_reserveringid_foreign` FOREIGN KEY (`reservering_id`) REFERENCES `reserveringen` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf16;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `payments` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `payment_id` varchar(255) DEFAULT NULL,
  `betaalstatus` varchar(255) DEFAULT NULL,
  `description` varchar(255) DEFAULT NULL,
  `paidBack` decimal(10,5) DEFAULT NULL,
  `reservering_id` char(36) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `payments_reserveringid_foreign` (`reservering_id`),
  CONSTRAINT `payments_reserveringid_foreign` FOREIGN KEY (`reservering_id`) REFERENCES `reserveringen` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf16;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `prijzen` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `description` varchar(255) NOT NULL,
  `prijs` decimal(10,5) NOT NULL,
  `role` varchar(255) DEFAULT NULL,
  `voorstelling_id` int unsigned NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `prijzen_voorstellingid_foreign` (`voorstelling_id`),
  CONSTRAINT `prijzen_voorstellingid_foreign` FOREIGN KEY (`voorstelling_id`) REFERENCES `voorstellingen` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf16;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `reserveringen` (
  `id` char(36) NOT NULL,
  `naam` varchar(255) NOT NULL,
  `email` varchar(255) NOT NULL,
  `opmerking` varchar(255) DEFAULT NULL,
  `opmerking_gebruiker` varchar(255) DEFAULT NULL,
  `status` varchar(255) DEFAULT NULL,
  `wachtlijst` tinyint(1) DEFAULT '0',
  `ingenomen` datetime DEFAULT NULL,
  `iban` varchar(255) DEFAULT NULL,
  `tennamevan` varchar(255) DEFAULT NULL,
  `uitvoering_id` int unsigned NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `reserveringen_uitvoeringid_foreign` (`uitvoering_id`),
  KEY `createdAt` (`created_at`),
  CONSTRAINT `reserveringen_uitvoeringid_foreign` FOREIGN KEY (`uitvoering_id`) REFERENCES `uitvoeringen` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf16;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `statusupdates` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `status` varchar(255) NOT NULL,
  `reservering_id` char(36) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `statusupdates_reserveringid_foreign` (`reservering_id`),
  CONSTRAINT `statusupdates_reserveringid_foreign` FOREIGN KEY (`reservering_id`) REFERENCES `reserveringen` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf16;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `tickets` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `betaald` tinyint(1) DEFAULT '0',
  `tekoop` tinyint(1) DEFAULT '0',
  `geannuleerd` tinyint(1) DEFAULT '0',
  `verkocht` tinyint(1) DEFAULT '0',
  `saldo` decimal(10,5) DEFAULT '0.00000',
  `payment_id` int unsigned DEFAULT NULL,
  `reservering_id` char(36) NOT NULL,
  `prijs_id` int unsigned NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `tickets_paymentid_foreign` (`payment_id`),
  KEY `tickets_reserveringid_foreign` (`reservering_id`),
  CONSTRAINT `tickets_paymentid_foreign` FOREIGN KEY (`payment_id`) REFERENCES `payments` (`id`) ON DELETE CASCADE,
  CONSTRAINT `tickets_reserveringid_foreign` FOREIGN KEY (`reservering_id`) REFERENCES `reserveringen` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf16;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `uitvoeringen` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `aanvang` datetime NOT NULL,
  `gereserveerd` int NOT NULL DEFAULT '0',
  `wachtlijst` int NOT NULL DEFAULT '0',
  `te_koop` int NOT NULL DEFAULT '0',
  `vrije_plaatsen` int NOT NULL DEFAULT '0',
  `deur_open` datetime NOT NULL,
  `extra_text` varchar(255) DEFAULT NULL,
  `aantal_plaatsen` int NOT NULL,
  `voorstelling_id` int unsigned NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `uitvoeringen_voorstellingid_foreign` (`voorstelling_id`),
  CONSTRAINT `uitvoeringen_voorstellingid_foreign` FOREIGN KEY (`voorstelling_id`) REFERENCES `voorstellingen` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf16;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` char(36) NOT NULL,
  `username` varchar(255) NOT NULL,
  `name` varchar(255) NOT NULL,
  `email` varchar(255) NOT NULL,
  `password` text NOT NULL,
  `role` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_email_unique` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf16;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `voorstellingen` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NOT NULL,
  `description` text NOT NULL,
  `opmerkingen` varchar(255) DEFAULT NULL,
  `active` tinyint(1) DEFAULT '1',
  `url` varchar(255) DEFAULT NULL,
  `locatie` varchar(255) DEFAULT NULL,
  `poster` varchar(255) DEFAULT NULL,
  `thumbnail` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `voorstellingen_title_unique` (`title`)
) ENGINE=InnoDB DEFAULT CHARSET=utf16;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;


CREATE PROCEDURE `update_counts`(IN `V_uitvoering_id` INT)
BEGIN
    DECLARE V_tekoop, V_gereserveerd, V_wachtlijst int;
    
    SET V_tekoop = (
        SELECT count(*) 
        FROM tickets t 
        WHERE t.tekoop 
            AND NOT t.geannuleerd 
            AND NOT t.verkocht 
            AND t.reservering_id IN (
                SELECT id from reserveringen where uitvoering_id = V_uitvoering_id AND NOT wachtlijst));

    SET V_gereserveerd =  (
        SELECT count(*) 
        FROM tickets t 
        WHERE 
            NOT t.geannuleerd 
            AND NOT t.verkocht 
            AND NOT t.saldo > 0
            AND t.reservering_id IN (
            SELECT id from reserveringen where uitvoering_id = V_uitvoering_id AND NOT wachtlijst));

    SET V_wachtlijst = (
        SELECT count(*) FROM tickets t WHERE 
            NOT t.geannuleerd 
            AND NOT t.verkocht 
            AND t.reservering_id IN (
                SELECT id from reserveringen where uitvoering_id = V_uitvoering_id AND wachtlijst));

    update uitvoeringen 
        set te_koop = V_tekoop,       
            gereserveerd =  V_gereserveerd, 
            wachtlijst =  V_wachtlijst
        WHERE id=V_uitvoering_id; 
END;

CREATE TRIGGER `uitvoeringen_before_insert` BEFORE INSERT ON `uitvoeringen`
 FOR EACH ROW BEGIN
    SET NEW.vrije_plaatsen = NEW.aantal_plaatsen;
END;

CREATE TRIGGER `uitvoeringen_before_update` BEFORE UPDATE ON `uitvoeringen`
 FOR EACH ROW BEGIN
    SET NEW.vrije_plaatsen = NEW.aantal_plaatsen - NEW.gereserveerd + NEW.te_koop;
#    IF NEW.vrije_plaatsen < 0 THEN
#        SIGNAL SQLSTATE '04500' SET MESSAGE_TEXT = 'aantal vrije plaatsen < 0';
#    END IF;
END;

CREATE TRIGGER `reserveringen_after_update` AFTER UPDATE ON `reserveringen`
 FOR EACH ROW BEGIN
    IF NEW.wachtlijst <> OLD.wachtlijst OR NEW.uitvoering_id <> OLD.uitvoering_id THEN
        CALL update_counts(NEW.uitvoering_id);
    END IF;
    IF NEW.uitvoering_id <> OLD.uitvoering_id THEN
        CALL update_counts(OLD.uitvoering_id);
    END IF;

END;

CREATE TRIGGER `tickets_after_delete` AFTER DELETE ON `tickets`
 FOR EACH ROW BEGIN
    CALL update_counts(( SELECT MAX( uitvoering_id) FROM reserveringen WHERE id=OLD.reservering_id ));
END
;

CREATE TRIGGER `tickets_after_insert` AFTER INSERT ON `tickets`
 FOR EACH ROW BEGIN
    CALL update_counts(( SELECT MAX(uitvoering_id) FROM reserveringen WHERE id=NEW.reservering_id ));
END;

CREATE TRIGGER `tickets_after_update` AFTER UPDATE ON `tickets`
 FOR EACH ROW BEGIN
    CALL update_counts(( SELECT MAX(uitvoering_id) FROM reserveringen WHERE id=NEW.reservering_id ));
END;
