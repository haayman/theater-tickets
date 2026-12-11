-- Database voor de MySQL-container tijdens ontwikkelen (docker-compose.yml in de
-- root). Alleen bij de eerste start, als het volume nog leeg is. Het schema maakt de
-- API zelf (de migraties).
--
-- Eén database voor alle thema's: de gegevens zijn niet van een organisatie (het
-- thema bepaalt alleen vormgeving, mails en instellingen), zo zijn de sites met
-- dezelfde voorstellingen en reserveringen te vergelijken.

CREATE DATABASE tickets_dev;
CREATE USER 'tickets'@'%' IDENTIFIED BY 'tickets';
GRANT ALL PRIVILEGES ON tickets_dev.* TO 'tickets'@'%';

-- de oliebollenactie (dev:oliebollen) is een aparte installatie: eigen gegevens
CREATE DATABASE oliebollen_dev;
GRANT ALL PRIVILEGES ON oliebollen_dev.* TO 'tickets'@'%';
