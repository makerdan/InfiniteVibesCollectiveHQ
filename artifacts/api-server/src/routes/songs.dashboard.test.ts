import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import { inArray } from "drizzle-orm";
import { GetDashboardResponse } from "@workspace/api-zod";
import { db, pool, releasesTable } from "@workspace/db";
import songsRouter from "./songs";

const releaseStatuses = ["draft", "preparing", "ready", "released"] as const;

test("dashboard release totals match saved records across creation and status changes", async () => {
  const app = express();
  app.use(songsRouter);
  const server = app.listen(0, "127.0.0.1");
  const fixtureReleaseIds: number[] = [];

  try {
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");

    const dashboard = async () => {
      const response = await fetch(
        `http://127.0.0.1:${address.port}/hq/dashboard`,
      );
      assert.equal(response.status, 200);
      return GetDashboardResponse.parse(await response.json());
    };

    const assertReleaseCountsMatchSavedRecords = async () => {
      const savedReleases = await db
        .select({ status: releasesTable.status })
        .from(releasesTable);
      const expected = {
        totalReleases: savedReleases.length,
        draftReleases: savedReleases.filter(({ status }) => status === "draft")
          .length,
        preparingReleases: savedReleases.filter(
          ({ status }) => status === "preparing",
        ).length,
        readyReleases: savedReleases.filter(({ status }) => status === "ready")
          .length,
        releasedReleases: savedReleases.filter(
          ({ status }) => status === "released",
        ).length,
      };
      const response = await dashboard();
      assert.deepEqual(
        {
          totalReleases: response.totalReleases,
          draftReleases: response.draftReleases,
          preparingReleases: response.preparingReleases,
          readyReleases: response.readyReleases,
          releasedReleases: response.releasedReleases,
        },
        expected,
      );
      return expected;
    };

    const initialCounts = await assertReleaseCountsMatchSavedRecords();
    if (initialCounts.totalReleases === 0) {
      assert.deepEqual(initialCounts, {
        totalReleases: 0,
        draftReleases: 0,
        preparingReleases: 0,
        readyReleases: 0,
        releasedReleases: 0,
      });
    }

    const stamp = Date.now();
    const insertedReleases = await db
      .insert(releasesTable)
      .values(
        releaseStatuses.map((status, index) => ({
          title: `Dashboard count regression ${stamp} ${index}`,
          status,
        })),
      )
      .returning({ id: releasesTable.id });
    fixtureReleaseIds.push(...insertedReleases.map(({ id }) => id));

    const mixedCounts = await assertReleaseCountsMatchSavedRecords();
    assert.equal(mixedCounts.totalReleases, initialCounts.totalReleases + 4);
    for (const status of releaseStatuses) {
      const countKey = `${status}Releases` as const;
      assert.equal(mixedCounts[countKey], initialCounts[countKey] + 1);
    }

    const [draftRelease, readyRelease] = fixtureReleaseIds.filter(
      (_, index) => index === 0 || index === 2,
    );
    assert.ok(draftRelease && readyRelease);
    await db
      .update(releasesTable)
      .set({ status: "released" })
      .where(inArray(releasesTable.id, [draftRelease]));
    await db
      .update(releasesTable)
      .set({ status: "preparing" })
      .where(inArray(releasesTable.id, [readyRelease]));

    const changedCounts = await assertReleaseCountsMatchSavedRecords();
    assert.equal(changedCounts.totalReleases, mixedCounts.totalReleases);
    assert.equal(changedCounts.draftReleases, mixedCounts.draftReleases - 1);
    assert.equal(
      changedCounts.preparingReleases,
      mixedCounts.preparingReleases + 1,
    );
    assert.equal(changedCounts.readyReleases, mixedCounts.readyReleases - 1);
    assert.equal(
      changedCounts.releasedReleases,
      mixedCounts.releasedReleases + 1,
    );
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    if (fixtureReleaseIds.length) {
      await db
        .delete(releasesTable)
        .where(inArray(releasesTable.id, fixtureReleaseIds));
    }
    await pool.end();
  }
});
