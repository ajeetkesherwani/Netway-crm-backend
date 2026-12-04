const express = require('express');
const router = express.Router();
const paymentController = require('../../controllers/admin/payment/paymentController');
const {getPendingPayments} = require('../../controllers/admin/payment/getPendingPayments');
const {getCompletePayments} = require('../../controllers/admin/payment/getCompletePayments');
const {getFilteredPayments} = require('../../controllers/admin/payment/paymentFilter');
const { getPaymentCollection } = require("../../controllers/admin/payment/getPaymentCollection");
const {
  getFailedPayments,
  getUnconfirmedPayments,
  updateFailedPayment,
} = require("../../controllers/admin/payment/gatewayPaymentLists");
const {
  adminAuthenticate,
} = require("../../controllers/admin/auth/adminAuthenticate");

router.post('/create', adminAuthenticate,paymentController.createPayment);
router.get('/', adminAuthenticate,paymentController.getAllPayments);
router.get('/pendingPayments', adminAuthenticate, getPendingPayments);
router.get('/completePayments', adminAuthenticate, getCompletePayments);
router.get('/failedPayments', adminAuthenticate, getFailedPayments);
router.get('/unconfirmedPayments', adminAuthenticate, getUnconfirmedPayments);
router.patch('/:id/failed-action', adminAuthenticate, updateFailedPayment);
router.get('/collection', adminAuthenticate, getPaymentCollection);
router.post('/:id/receive', adminAuthenticate, paymentController.receivePayment);
router.patch('/:id/pending', adminAuthenticate, paymentController.updatePendingPayment);
router.get('/:id', adminAuthenticate,paymentController.getPaymentById);
router.put('/:id', adminAuthenticate,paymentController.updatePayment);
router.delete('/:id', adminAuthenticate,paymentController.deletePayment);
router.get('/filter/payments',  getFilteredPayments);


module.exports = router;