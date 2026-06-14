# DaddySchool — build, run, deploy helpers.

REGISTRY ?= docker.mau.guru/library
IMAGE    ?= daddyschool
TAG      ?= $(shell date -u +%Y%m%d-%H%M%S)
PB_VERSION ?= 0.36.7
PORT     ?= 8090

# Local PocketBase scratch (download cached under .pbtest, gitignored).
PB_DIR := .pbtest
PB_BIN := $(PB_DIR)/pocketbase

.PHONY: help
help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

## ---- Local dev ----------------------------------------------------------

$(PB_BIN):
	mkdir -p $(PB_DIR)
	curl -fsSL "https://github.com/pocketbase/pocketbase/releases/download/v$(PB_VERSION)/pocketbase_$(PB_VERSION)_linux_amd64.zip" -o $(PB_DIR)/pb.zip
	cd $(PB_DIR) && unzip -oq pb.zip && rm -f pb.zip

.PHONY: dev-pb
dev-pb: $(PB_BIN) ## Run PocketBase locally with our migrations + hooks (:$(PORT))
	$(PB_BIN) serve --dir $(PB_DIR)/pb_data \
		--migrationsDir pocketbase/pb_migrations \
		--hooksDir pocketbase/pb_hooks \
		--http=127.0.0.1:$(PORT)

.PHONY: dev-web
dev-web: ## Run the Vite dev server (proxies /api to :$(PORT))
	cd web && npm install && VITE_PB_PROXY=http://127.0.0.1:$(PORT) npm run dev

.PHONY: superuser
superuser: $(PB_BIN) ## Create/update a local superuser (EMAIL=, PASSWORD=)
	$(PB_BIN) superuser upsert "$(EMAIL)" "$(PASSWORD)" --dir $(PB_DIR)/pb_data

## ---- Content (schoolctl) ------------------------------------------------

.PHONY: schoolctl
schoolctl: ## Build the schoolctl binary
	cd schoolctl && go build -o schoolctl .

.PHONY: apply
apply: schoolctl ## Apply content/ to $$POCKETBASE_URL (needs PB_SUPERUSER_* env)
	./schoolctl/schoolctl apply -f content $(ARGS)

.PHONY: diff
diff: schoolctl ## Show what apply would change
	./schoolctl/schoolctl diff -f content

## ---- Web build / Docker image ------------------------------------------

.PHONY: web
web: ## Build the SPA (web/dist)
	cd web && npm ci && npm run build

.PHONY: image
image: ## Build + push the multi-arch image (REGISTRY/IMAGE:TAG)
	docker buildx build --platform linux/amd64,linux/arm64 \
		-t $(REGISTRY)/$(IMAGE):$(TAG) --push .
	@echo "pushed $(REGISTRY)/$(IMAGE):$(TAG)"

.PHONY: image-local
image-local: ## Build the image for the local arch and load it
	docker buildx build --load -t $(IMAGE):dev .
