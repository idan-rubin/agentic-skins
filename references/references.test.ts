import { test } from "node:test";
import { verifySkin } from "../contract/verify.ts";
import { hayiti } from "./hayiti.ts";
import { weightomo } from "./weightomo.ts";
import { references } from "./pins.ts";

test(`Hayiti ${references.hayiti.slice(0, 7)} implements the skin contract`, () => verifySkin(hayiti()));
test(`weightomo ${references.weightomo.slice(0, 7)} implements the skin contract`, () => verifySkin(weightomo()));
