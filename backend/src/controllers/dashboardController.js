const Inventory = require('../models/Inventory');
const Beneficiary = require('../models/Beneficiary');
const StockRequest = require('../models/StockRequest');
const StockTransfer = require('../models/StockTransfer');
const Distribution = require('../models/Distribution');
const Alert = require('../models/Alert');
const CooperativeStore = require('../models/CooperativeStore');
const DistributionTransaction = require('../models/DistributionTransaction');
const { successResponse, errorResponse } = require('../utils/response');
const { getAccessibleLocationIds } = require('../utils/locationScope');

const getDashboardSummary = async (req, res) => {
  try {
    const accessible = await getAccessibleLocationIds(req.user);
    const locFilter = accessible ? { locationId: { $in: accessible } } : {};
    const officeFilter = accessible ? { $in: accessible } : null;

    // 1. Stock overview
    const inventoryBatches = await Inventory.find({
      ...locFilter,
      status: 'available',
      expiryDate: { $gt: new Date() }
    }).populate('goodsId');

    const totalStockByGoods = {};
    inventoryBatches.forEach(b => {
      if (!b.goodsId) return;
      const key = b.goodsId.name;
      if (!totalStockByGoods[key]) {
        totalStockByGoods[key] = {
          name: b.goodsId.name,
          nameAm: b.goodsId.nameAm,
          unit: b.goodsId.unit,
          quantity: 0
        };
      }
      totalStockByGoods[key].quantity += b.quantity;
    });

    // Add simplified stock balances from cooperative stores (scoped to user's accessible locations)
    const storeFilter = officeFilter ? { kebeleId: officeFilter } : {};
    const stores = await CooperativeStore.find(storeFilter);
    stores.forEach(s => {
      s.stocks?.forEach(stk => {
        const key = stk.goodsName;
        if (!totalStockByGoods[key]) {
          totalStockByGoods[key] = {
            name: stk.goodsName,
            nameAm: stk.goodsNameAm,
            unit: stk.unit,
            quantity: 0
          };
        }
        totalStockByGoods[key].quantity += (stk.totalStock || 0);
      });
    });

    // 2. Beneficiaries count
    const benFilter = {};
    if (officeFilter) {
      benFilter.$or = [{ kebeleId: officeFilter }, { woredaId: officeFilter }];
    }
    const [totalBeneficiaries, verifiedBeneficiaries, registeredBeneficiaries, suspendedBeneficiaries] = await Promise.all([
      Beneficiary.countDocuments(benFilter),
      Beneficiary.countDocuments({ ...benFilter, status: 'verified' }),
      Beneficiary.countDocuments({ ...benFilter, status: 'registered' }),
      Beneficiary.countDocuments({ ...benFilter, status: 'suspended' })
    ]);

    // 3. Pending requests
    const reqFilter = { status: 'pending' };
    if (officeFilter) {
      reqFilter.$or = [{ fromLocationId: officeFilter }, { toLocationId: officeFilter }];
    }
    const pendingRequestsCount = await StockRequest.countDocuments(reqFilter);

    // 4. In-transit transfers
    const trfFilter = { status: 'in_transit' };
    if (officeFilter) {
      trfFilter.$or = [{ fromLocationId: officeFilter }, { toLocationId: officeFilter }];
    }
    const inTransitTransfersCount = await StockTransfer.countDocuments(trfFilter);

    // 5. Active alerts
    const alertFilter = { isDismissed: false };
    if (officeFilter) {
      alertFilter.locationId = officeFilter;
    }
    const [activeAlertsCount, recentAlerts] = await Promise.all([
      Alert.countDocuments(alertFilter),
      Alert.find(alertFilter)
        .populate('locationId', 'name code')
        .populate('goodsId', 'name')
        .sort({ createdAt: -1 })
        .limit(5)
    ]);

    // 6. Recent distributions (this month)
    const d = new Date();
    const periodKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const startOfMonth = new Date(d.getFullYear(), d.getMonth(), 1);
    const endOfMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
    const distFilter = { periodKey };
    const posFilter = {
      status: 'COLLECTED',
      collectedAt: { $gte: startOfMonth, $lte: endOfMonth }
    };
    if (officeFilter) {
      distFilter.kebeleId = officeFilter;
      posFilter.kebeleId = officeFilter;
    }
    const [legacyCount, posCount] = await Promise.all([
      Distribution.countDocuments(distFilter),
      DistributionTransaction.countDocuments(posFilter)
    ]);
    const monthlyDistributionsCount = legacyCount + posCount;

    return successResponse(res, {
      role: req.user.role,
      userOffice: req.user.locationId ? req.user.locationId.name : 'System-Wide',
      currentPeriod: periodKey,
      metrics: {
        totalStockByGoods: Object.values(totalStockByGoods),
        totalBeneficiaries,
        verifiedBeneficiaries,
        beneficiaryStatusBreakdown: {
          verified: verifiedBeneficiaries,
          registered: registeredBeneficiaries,
          suspended: suspendedBeneficiaries
        },
        pendingRequestsCount,
        inTransitTransfersCount,
        activeAlertsCount,
        monthlyDistributionsCount
      },
      recentAlerts
    }, 'Dashboard metrics retrieved');
  } catch (err) {
    console.error('Dashboard error:', err);
    return errorResponse(res, 'Failed to fetch dashboard metrics', 500);
  }
};

module.exports = {
  getDashboardSummary
};
