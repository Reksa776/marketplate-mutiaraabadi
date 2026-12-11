ALTER TABLE `promoclaim`
    ADD COLUMN `addressHash` CHAR(64) NULL;

DROP INDEX `promoclaim_promoId_quotaDate_nameHash_key` ON `promoclaim`;
DROP INDEX `promoclaim_promoId_quotaDate_phoneHash_key` ON `promoclaim`;
DROP INDEX `promoclaim_promoId_quotaDate_ipHash_key` ON `promoclaim`;
DROP INDEX `promoclaim_promoId_quotaDate_deviceKeyHash_key` ON `promoclaim`;

CREATE UNIQUE INDEX `promoclaim_promoId_nameHash_key`
    ON `promoclaim` (`promoId`, `nameHash`);
CREATE UNIQUE INDEX `promoclaim_promoId_phoneHash_key`
    ON `promoclaim` (`promoId`, `phoneHash`);
CREATE UNIQUE INDEX `promoclaim_promoId_addressHash_key`
    ON `promoclaim` (`promoId`, `addressHash`);
CREATE UNIQUE INDEX `promoclaim_promoId_ipHash_key`
    ON `promoclaim` (`promoId`, `ipHash`);
CREATE UNIQUE INDEX `promoclaim_promoId_deviceKeyHash_key`
    ON `promoclaim` (`promoId`, `deviceKeyHash`);
CREATE INDEX `promoclaim_promoId_checkoutOrderId_idx`
    ON `promoclaim` (`promoId`, `checkoutOrderId`);
