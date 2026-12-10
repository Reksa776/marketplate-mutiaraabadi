ALTER TABLE `promoclaim`
    ADD COLUMN `nameHash` CHAR(64) NULL,
    ADD COLUMN `phoneHash` CHAR(64) NULL,
    ADD COLUMN `ipHash` CHAR(64) NULL,
    ADD COLUMN `deviceKeyHash` CHAR(64) NULL;

CREATE UNIQUE INDEX `promoclaim_promoId_quotaDate_nameHash_key`
    ON `promoclaim` (`promoId`, `quotaDate`, `nameHash`);
CREATE UNIQUE INDEX `promoclaim_promoId_quotaDate_phoneHash_key`
    ON `promoclaim` (`promoId`, `quotaDate`, `phoneHash`);
CREATE UNIQUE INDEX `promoclaim_promoId_quotaDate_ipHash_key`
    ON `promoclaim` (`promoId`, `quotaDate`, `ipHash`);
CREATE UNIQUE INDEX `promoclaim_promoId_quotaDate_deviceKeyHash_key`
    ON `promoclaim` (`promoId`, `quotaDate`, `deviceKeyHash`);
