'use strict';

// ServiceManager - 管理服务配置的核心类
class ServiceManager {
  constructor() {
    this.STORAGE_KEY = 'serviceConfig';
    this.VERSION = '1.0';
  }

  // 默认服务配置
  getDefaultServices() {
    return [
      {
        id: "home",
        name: "首页",
        value: "/#/overview/",
        type: "normal",
        isDefault: true,
        order: 0
      },
      {
        id: "replace_host",
        name: "替换Host",
        value: "special_replace_host",
        type: "special",
        order: 1
      },
      {
        id: "shark",
        name: "Shark",
        value: ":1111/",
        type: "normal",
        order: 2
      },
      {
        id: "yarn_running",
        name: "Yarn(Running)",
        value: ":8089/cluster/apps/RUNNING",
        type: "normal",
        order: 3
      },
      {
        id: "yarn",
        name: "Yarn",
        value: ":8089/",
        type: "normal",
        order: 4
      },
      {
        id: "rnacos",
        name: "rnacos",
        value: ":10848/rnacos",
        type: "normal",
        order: 5
      },
      {
        id: "nacos",
        name: "Nacos",
        value: ":8848/nacos",
        type: "normal",
        order: 6
      }
    ];
  }

  // 获取所有服务
  async getServices() {
    return new Promise((resolve) => {
      chrome.storage.sync.get([this.STORAGE_KEY], (result) => {
        if (result[this.STORAGE_KEY]) {
          const config = result[this.STORAGE_KEY];
          // 按order排序
          const sortedServices = config.services.sort((a, b) => a.order - b.order);
          resolve(sortedServices);
        } else {
          // 首次使用，返回默认服务并保存
          const defaultServices = this.getDefaultServices();
          this.saveServices(defaultServices);
          resolve(defaultServices);
        }
      });
    });
  }

  // 保存服务配置
  async saveServices(services) {
    return new Promise((resolve) => {
      const config = {
        version: this.VERSION,
        services: services,
        defaultServiceId: this.getDefaultServiceId(services)
      };
      chrome.storage.sync.set({ [this.STORAGE_KEY]: config }, () => {
        resolve();
      });
    });
  }

  // 添加新服务
  async addService(service) {
    const services = await this.getServices();
    const maxOrder = Math.max(...services.map(s => s.order), -1);
    
    const newService = {
      ...service,
      id: service.id || this.generateId(),
      order: maxOrder + 1,
      isDefault: services.length === 0 // 如果是第一个服务，设为默认
    };
    
    services.push(newService);
    await this.saveServices(services);
    return newService;
  }

  // 更新服务
  async updateService(serviceId, updates) {
    const services = await this.getServices();
    const index = services.findIndex(s => s.id === serviceId);
    
    if (index !== -1) {
      services[index] = { ...services[index], ...updates };
      await this.saveServices(services);
      return services[index];
    }
    return null;
  }

  // 删除服务
  async deleteService(serviceId) {
    const services = await this.getServices();
    const filteredServices = services.filter(s => s.id !== serviceId);
    
    // 如果删除的是默认服务，将第一个服务设为默认
    const deletedService = services.find(s => s.id === serviceId);
    if (deletedService && deletedService.isDefault && filteredServices.length > 0) {
      filteredServices[0].isDefault = true;
    }
    
    await this.saveServices(filteredServices);
    return filteredServices;
  }

  // 重新排序服务
  async reorderServices(serviceIds) {
    const services = await this.getServices();
    const reorderedServices = serviceIds.map((id, index) => {
      const service = services.find(s => s.id === id);
      return { ...service, order: index };
    });
    
    await this.saveServices(reorderedServices);
    return reorderedServices;
  }

  // 获取默认服务
  async getDefaultService() {
    const services = await this.getServices();
    return services.find(s => s.isDefault) || services[0];
  }

  // 设置默认服务
  async setDefaultService(serviceId) {
    const services = await this.getServices();
    services.forEach(s => {
      s.isDefault = s.id === serviceId;
    });
    
    await this.saveServices(services);
    return services.find(s => s.id === serviceId);
  }

  // 获取默认服务ID
  getDefaultServiceId(services) {
    const defaultService = services.find(s => s.isDefault);
    return defaultService ? defaultService.id : (services[0] ? services[0].id : null);
  }

  // 生成唯一ID
  generateId() {
    return 'service_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  // 验证服务数据
  validateService(service) {
    const errors = [];
    
    if (!service.name || service.name.trim() === '') {
      errors.push('服务名称不能为空');
    }
    
    if (!service.value || service.value.trim() === '') {
      errors.push('服务值不能为空');
    }
    
    if (!service.type || !['normal', 'special'].includes(service.type)) {
      errors.push('服务类型必须是 normal 或 special');
    }
    
    return errors;
  }

  // 数据迁移 - 从硬编码版本迁移到可配置版本
  async migrateFromHardcoded() {
    return new Promise((resolve) => {
      chrome.storage.sync.get([this.STORAGE_KEY], (result) => {
        if (!result[this.STORAGE_KEY]) {
          // 没有配置数据，执行迁移
          const defaultServices = this.getDefaultServices();
          this.saveServices(defaultServices).then(() => {
            console.log('服务配置已从硬编码版本迁移');
            resolve(true);
          });
        } else {
          resolve(false);
        }
      });
    });
  }
}

// 导出单例
window.ServiceManager = window.ServiceManager || new ServiceManager();