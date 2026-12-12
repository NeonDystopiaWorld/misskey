/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class NeonDystopiaSettings1796735008727 {
    name = 'NeonDystopiaSettings1796735008727'

    async up(queryRunner) {
        await queryRunner.query(`CREATE TABLE "neon_dystopia_settings" ("id" varchar(1) NOT NULL, "mediaProxyBypassInstances" text array NOT NULL DEFAULT '{}', CONSTRAINT "PK_neon_dystopia_settings" PRIMARY KEY ("id"))`);
    }

    async down(queryRunner) {
        await queryRunner.query(`DROP TABLE "neon_dystopia_settings"`);
    }
}
