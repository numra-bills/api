import express from "express";
import { getAccount, getAccounts, patchAccount, postAccount, removeAccount } from "../controllers/accountsController.js";
import { getAccountDocument } from "../controllers/documentsController.js";
import { getReadings, postReading } from "../controllers/readingsController.js";
import { getMe, patchMe } from "../controllers/usersController.js";
import { getRequests, postRequest } from "../controllers/requestsController.js";
import { listProviders } from "../controllers/providersController.js";
import { requireUser } from "../http/requireUser.js";

const router = express.Router();

router.get("/providers", listProviders);
router.get("/provider-requests", requireUser, getRequests);
router.post("/provider-requests", requireUser, postRequest);
router.get("/me", requireUser, getMe);
router.patch("/me", requireUser, patchMe);
router.get("/me/bills", requireUser, getAccounts);
router.post("/me/bills", requireUser, postAccount);
router.get("/me/bills/:id/document", requireUser, getAccountDocument);
router.get("/me/bills/:id/meter-readings", requireUser, getReadings);
router.post("/me/bills/:id/meter-readings", requireUser, postReading);
router.get("/me/bills/:id", requireUser, getAccount);
router.patch("/me/bills/:id", requireUser, patchAccount);
router.delete("/me/bills/:id", requireUser, removeAccount);

export default router;
